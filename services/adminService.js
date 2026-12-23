const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const { parse: parseCsv } = require('csv-parse/sync');
const XLSX = require('xlsx');
const { User, Student, CR, Admin } = require('../models/User');
const CRMapping = require('../models/CRMapping');
const Section = require('../models/Section');
const Course = require('../models/Course');
const Room = require('../models/Room');
const TimetableEntry = require('../models/TimetableEntry');
const MakeupBooking = require('../models/MakeupBooking');
const RoomReservation = require('../models/RoomReservation');
const AuditLog = require('../models/AuditLog');
const cache = require('../utils/cache');
const { writeAuditLog } = require('../utils/audit');
const { validateTimeRange, timeToMinutes, getDayOfWeekFromDate, getTodayDateString, addDaysToDate } = require('../utils/time');
const { BOOKING_STATUS, BCRYPT_ROUNDS, DAYS_OF_WEEK, ROLES } = require('../config/constants');
const { resolveTargetSlots } = require('./crService');
const studentService = require('./studentService');
const notificationService = require('./notificationService');
const SlotCatalog = require('../models/SlotCatalog');
const { CANCELLED_STATUSES, enrichBookings, cancelLinkedTeacherRequest } = require('./bookingView');

async function getAdminOverview() {
  const now = new Date();
  const today = getTodayDateString();
  const weekEnd = addDaysToDate(today, 7);
  const nowMins = now.getHours() * 60 + now.getMinutes();
  const week = { date: { $gte: today, $lte: weekEnd } };
  const [totalWeek, confirmedWeek, cancelledWeek, rooms, slots, classes, reservations, failedCount] = await Promise.all([
    MakeupBooking.countDocuments(week),
    MakeupBooking.countDocuments({ ...week, status: BOOKING_STATUS.CONFIRMED }),
    MakeupBooking.countDocuments({ ...week, status: { $in: CANCELLED_STATUSES } }),
    Room.find({ active: true }).select('roomId').lean(),
    SlotCatalog.find({}).lean(),
    TimetableEntry.find({ dayOfWeek: getDayOfWeekFromDate(today) }).select('roomId slotId').lean(),
    RoomReservation.find({ date: today }).select('roomId slotId').lean(),
    require('../models/FailedNotification').countDocuments({ status: 'pending' }),
  ]);

  // Regular classes and makeup reservations both occupy a room.
  const busy = new Set([...classes, ...reservations].map((e) => `${e.roomId}:${e.slotId}`));
  const remaining = slots.filter((s) => timeToMinutes(s.endTime) > nowMins);
  const current = remaining.find((s) => timeToMinutes(s.startTime) <= nowMins);
  const isFree = (room, slot) => !busy.has(`${room.roomId}:${slot.slotId}`);

  return {
    makeupsThisWeek: totalWeek,
    confirmedThisWeek: confirmedWeek,
    cancelledThisWeek: cancelledWeek,
    availableRoomsToday: rooms.filter((r) => remaining.some((s) => isFree(r, s))).length,
    availableRoomsNow: current ? rooms.filter((r) => isFree(r, current)).length : null,
    totalRooms: rooms.length,
    failedNotificationsCount: failedCount,
  };
}

async function monitorRequests(filters = {}, { maxLimit = 100 } = {}) {
  const {
    date,
    startDate,
    endDate,
    courseCode,
    sectionId,
    crId,
    status,
    page = 1,
    limit = 20,
    sortBy = 'date',
    sortOrder = 'desc',
  } = filters;

  const query = {};
  if (date) query.date = date;
  if (startDate || endDate) {
    query.date = {};
    if (startDate) query.date.$gte = startDate;
    if (endDate) query.date.$lte = endDate;
  }
  if (courseCode) query.courseCode = String(courseCode).toUpperCase();
  if (sectionId) query.sectionId = sectionId;
  if (crId) query.crId = crId;
  const scope = { ...query };
  if (status === BOOKING_STATUS.CANCELLED) {
    // CR cancellations and Admin revocations are both cancelled classes.
    query.status = { $in: CANCELLED_STATUSES };
  } else if (status && status !== 'All') {
    query.status = status;
  }

  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.min(maxLimit, Math.max(1, Number(limit) || 20));
  const sortObj = { [sortBy]: sortOrder === 'asc' ? 1 : -1, startTime: 1 };

  const [bookings, total, allCount, confirmedCount, cancelledCount] = await Promise.all([
    MakeupBooking.find(query)
      .sort(sortObj)
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum)
      .lean(),
    MakeupBooking.countDocuments(query),
    MakeupBooking.countDocuments(scope),
    MakeupBooking.countDocuments({ ...scope, status: BOOKING_STATUS.CONFIRMED }),
    MakeupBooking.countDocuments({ ...scope, status: { $in: CANCELLED_STATUSES } }),
  ]);

  return {
    bookings: await enrichBookings(bookings),
    total,
    allCount,
    confirmedCount,
    cancelledCount,
    page: pageNum,
    limit: limitNum,
    totalPages: Math.ceil(total / limitNum) || 1,
    message: bookings.length === 0 ? 'No bookings found.' : null,
  };
}

async function revokeBooking(adminUser, bookingId, reason, { ip } = {}) {
  if (!reason || !String(reason).trim()) {
    return { ok: false, status: 400, error: 'Revocation reason is required' };
  }

  const booking = await MakeupBooking.findOne({ bookingId });
  if (!booking) {
    return { ok: false, status: 404, error: 'Booking not found' };
  }
  if (booking.status === BOOKING_STATUS.REVOKED || booking.status === BOOKING_STATUS.CANCELLED) {
    return { ok: false, status: 400, error: `Booking is already ${booking.status}` };
  }

  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const before = booking.toObject();
      booking.status = BOOKING_STATUS.REVOKED;
      booking.revokedBy = adminUser.userId;
      booking.revokedAt = new Date();
      booking.reason = String(reason).trim();
      await booking.save({ session });

      await RoomReservation.deleteMany({ bookingId: booking.bookingId }).session(session);
      await cancelLinkedTeacherRequest(booking.bookingId, session);

      await writeAuditLog(
        {
          actorId: adminUser.userId,
          role: adminUser.role,
          action: 'BOOKING_REVOKED',
          entityType: 'MakeupBooking',
          entityId: booking.bookingId,
          before: { status: before.status },
          after: { status: booking.status, reason: booking.reason },
          ip,
          success: true,
        },
        session
      );
    });
  } finally {
    await session.endSession();
  }

  await notificationService.notifyBookingRevoked(booking, booking.reason);
  return { ok: true, status: 200, data: { message: 'Booking revoked', booking: booking.toObject() } };
}

async function flagBooking(adminUser, bookingId, flagReason, { ip } = {}) {
  const booking = await MakeupBooking.findOneAndUpdate(
    { bookingId },
    { $set: { flagged: true, flagReason: flagReason || 'Flagged for follow-up' } },
    { new: true }
  ).lean();
  if (!booking) {
    return { ok: false, status: 404, error: 'Booking not found' };
  }
  await writeAuditLog({
    actorId: adminUser.userId,
    role: adminUser.role,
    action: 'BOOKING_FLAGGED',
    entityType: 'MakeupBooking',
    entityId: bookingId,
    after: { flagged: true, flagReason: booking.flagReason },
    ip,
    success: true,
  });
  return { ok: true, status: 200, data: { booking } };
}

async function detectMakeupConflicts({ roomId, dayOfWeek, slotIds }) {
  const confirmed = await MakeupBooking.find({
    roomId,
    status: BOOKING_STATUS.CONFIRMED,
    date: { $gte: getTodayDateString() },
    slotIds: { $in: slotIds },
  });
  const conflicts = [];
  for (const bk of confirmed) {
    if (getDayOfWeekFromDate(bk.date) === dayOfWeek) {
      bk.flagged = true;
      bk.flagReason = `Conflicts with updated timetable in ${roomId} on ${dayOfWeek}`;
      await bk.save();
      conflicts.push(bk.bookingId);
    }
  }
  return conflicts;
}

// A displayed class spans several 30-minute entries; match all of them.
function blockFilter({ sectionId, dayOfWeek, roomId, courseCode, startTime, endTime }) {
  const text = (value) => String(value || '');
  return {
    sectionId: text(sectionId),
    dayOfWeek: text(dayOfWeek),
    roomId: text(roomId),
    courseCode: text(courseCode).toUpperCase(),
    startTime: { $gte: text(startTime), $lt: text(endTime) },
  };
}

async function updateTimetable(adminUser, operation, payload, { ip } = {}) {
  if (operation === 'delete') {
    const { entryId, ...block } = payload || {};
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        let filter = {};
        if (entryId) {
          filter = { _id: entryId };
        } else {
          filter = blockFilter(block);
        }
        const existing = await TimetableEntry.find(filter).session(session).lean();
        if (!existing.length) {
          const err = new Error('Timetable entry not found');
          err.statusCode = 404;
          throw err;
        }
        await TimetableEntry.deleteMany(filter).session(session);
        await writeAuditLog(
          {
            actorId: adminUser.userId,
            role: adminUser.role,
            action: 'TIMETABLE_DELETED',
            entityType: 'TimetableEntry',
            entityId: existing[0]._id.toString(),
            before: existing,
            ip,
            success: true,
          },
          session
        );
      });
      cache.invalidate('timetable:');
      return { ok: true, status: 200, data: { message: 'Changes Successful' } };
    } catch (err) {
      return {
        ok: false,
        status: err.statusCode || 500,
        error: err.statusCode === 404 ? err.message : 'Update failed. Contact support.',
      };
    } finally {
      await session.endSession();
    }
  }

  // Add or Modify
  const {
    entryId,
    roomId,
    dayOfWeek,
    startTime,
    endTime,
    courseCode,
    sectionId,
    instructor,
    original,
    notifyStudents = false,
  } = payload || {};

  if (!roomId || !dayOfWeek || !startTime || !endTime || !courseCode || !sectionId) {
    return { ok: false, status: 400, error: 'All timetable fields are required' };
  }
  if (!DAYS_OF_WEEK.includes(dayOfWeek)) {
    return { ok: false, status: 400, error: 'Invalid day of week' };
  }

  const timeCheck = validateTimeRange(startTime, endTime);
  if (!timeCheck.valid) {
    return { ok: false, status: 400, error: timeCheck.error };
  }

  const [room, section, course, targetSlots] = await Promise.all([
    Room.findOne({ roomId, active: true }).lean(),
    Section.findOne({ sectionId }).lean(),
    Course.findOne({ courseCode: String(courseCode).toUpperCase() }).lean(),
    resolveTargetSlots(timeCheck.start24, timeCheck.end24),
  ]);

  if (!room) return { ok: false, status: 404, error: 'Room not found' };
  if (!section) return { ok: false, status: 404, error: 'Section not found' };
  if (!course) return { ok: false, status: 404, error: 'Course not found' };
  if (section.studentCount > room.capacity) {
    return { ok: false, status: 400, error: 'Room capacity exceeds' };
  }
  if (!targetSlots.length) {
    return { ok: false, status: 400, error: 'Invalid Time Format' };
  }

  const slotIds = targetSlots.map((s) => s.slotId);
  const resolvedInstructor = instructor || course.instructorName;

  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      if (operation === 'update' && original) {
        const removed = await TimetableEntry.deleteMany(blockFilter(original)).session(session);
        if (!removed.deletedCount) {
          const err = new Error('This class was changed by someone else. Refresh and try again.');
          err.statusCode = 404;
          throw err;
        }
      } else if (operation === 'update' && entryId) {
        const oldEntry = await TimetableEntry.findById(entryId).session(session);
        if (oldEntry) {
          await TimetableEntry.deleteMany({
            sectionId: oldEntry.sectionId,
            dayOfWeek: oldEntry.dayOfWeek,
            roomId: oldEntry.roomId,
            courseCode: oldEntry.courseCode,
          }).session(session);
        }
      }

      const docs = targetSlots.map((slot) => ({
        roomId,
        dayOfWeek,
        slotId: slot.slotId,
        startTime: slot.startTime,
        endTime: slot.endTime,
        courseCode: course.courseCode,
        sectionId,
        instructor: resolvedInstructor,
      }));

      await TimetableEntry.insertMany(docs, { session });

      await writeAuditLog(
        {
          actorId: adminUser.userId,
          role: adminUser.role,
          action: operation === 'update' ? 'TIMETABLE_UPDATED' : 'TIMETABLE_ADDED',
          entityType: 'TimetableEntry',
          entityId: `${sectionId}:${dayOfWeek}:${roomId}`,
          after: { roomId, dayOfWeek, startTime: timeCheck.start24, endTime: timeCheck.end24, courseCode: course.courseCode, sectionId },
          ip,
          success: true,
        },
        session
      );
    });
  } catch (err) {
    if (err.code === 11000) {
      return { ok: false, status: 409, error: 'Room/Timeslot already booked' };
    }
    if (err.statusCode === 404) return { ok: false, status: 404, error: err.message };
    return { ok: false, status: 500, error: 'Update failed. Contact support.' };
  } finally {
    await session.endSession();
  }

  cache.invalidate('timetable:');
  const conflictedBookings = await detectMakeupConflicts({ roomId, dayOfWeek, slotIds });

  if (notifyStudents) {
    await notificationService.notifyTimetableChanged(
      sectionId,
      `${course.courseCode} updated on ${dayOfWeek} (${timeCheck.start24} - ${timeCheck.end24}, Room ${roomId})`
    );
  }

  return {
    ok: true,
    status: operation === 'update' ? 200 : 201,
    data: {
      message: 'Changes Successful',
      conflictedBookings,
    },
  };
}

async function bulkUploadTimetable(adminUser, fileBuffer, originalName, { confirm = false, ip } = {}) {
  const ext = (originalName || '').toLowerCase();
  let rows = [];

  if (ext.endsWith('.xlsx') || ext.endsWith('.xls')) {
    const wb = XLSX.read(fileBuffer, { type: 'buffer' });
    const firstSheet = wb.SheetNames[0];
    rows = XLSX.utils.sheet_to_json(wb.Sheets[firstSheet], { defval: '' });
  } else {
    rows = parseCsv(fileBuffer.toString('utf8'), {
      columns: true,
      skip_empty_lines: true,
      trim: true,
    });
  }

  const [rooms, sections, courses] = await Promise.all([
    Room.find({ active: true }).lean(),
    Section.find({}).lean(),
    Course.find({}).lean(),
  ]);
  const roomMap = Object.fromEntries(rooms.map((r) => [r.roomId, r]));
  const sectionMap = Object.fromEntries(sections.map((s) => [s.sectionId, s]));
  const courseMap = Object.fromEntries(courses.map((c) => [c.courseCode, c]));

  const errors = [];
  const validRows = [];
  const seenKeys = new Set();

  for (let i = 0; i < rows.length; i += 1) {
    const rowNum = i + 2;
    const r = rows[i];
    const roomId = String(r.roomId || r.RoomID || '').trim();
    const dayOfWeek = String(r.dayOfWeek || r.Day || '').trim();
    const startTime = String(r.startTime || r.StartTime || '').trim();
    const endTime = String(r.endTime || r.EndTime || '').trim();
    const courseCode = String(r.courseCode || r.CourseCode || '').trim().toUpperCase();
    const sectionId = String(r.sectionId || r.SectionID || '').trim();
    const instructor = String(r.instructor || r.Instructor || '').trim();

    if (!roomId || !dayOfWeek || !startTime || !endTime || !courseCode || !sectionId) {
      errors.push({ row: rowNum, reason: 'Missing required column values' });
      continue;
    }
    if (!DAYS_OF_WEEK.includes(dayOfWeek)) {
      errors.push({ row: rowNum, reason: `Invalid dayOfWeek: ${dayOfWeek}` });
      continue;
    }
    const timeCheck = validateTimeRange(startTime, endTime);
    if (!timeCheck.valid) {
      errors.push({ row: rowNum, reason: timeCheck.error });
      continue;
    }
    const room = roomMap[roomId];
    if (!room) {
      errors.push({ row: rowNum, reason: `Unknown room: ${roomId}` });
      continue;
    }
    const section = sectionMap[sectionId];
    if (!section) {
      errors.push({ row: rowNum, reason: `Unknown section: ${sectionId}` });
      continue;
    }
    if (section.studentCount > room.capacity) {
      errors.push({ row: rowNum, reason: 'Room capacity exceeds' });
      continue;
    }
    const course = courseMap[courseCode];
    if (!course) {
      errors.push({ row: rowNum, reason: `Unknown course: ${courseCode}` });
      continue;
    }

    const slots = await resolveTargetSlots(timeCheck.start24, timeCheck.end24);
    let duplicateInFile = false;
    for (const s of slots) {
      const k = `${roomId}:${dayOfWeek}:${s.slotId}`;
      if (seenKeys.has(k)) {
        duplicateInFile = true;
        break;
      }
      seenKeys.add(k);
    }
    if (duplicateInFile) {
      errors.push({ row: rowNum, reason: 'Room/Timeslot already booked in upload file' });
      continue;
    }

    validRows.push({
      roomId,
      dayOfWeek,
      startTime: timeCheck.start24,
      endTime: timeCheck.end24,
      courseCode,
      sectionId,
      instructor: instructor || course.instructorName,
      slots,
    });
  }

  if (!confirm) {
    return {
      ok: true,
      status: 200,
      data: {
        preview: true,
        totalRows: rows.length,
        succeededCount: validRows.length,
        failedCount: errors.length,
        errors,
      },
    };
  }

  const docsToInsert = [];
  for (const vr of validRows) {
    for (const s of vr.slots) {
      docsToInsert.push({
        roomId: vr.roomId,
        dayOfWeek: vr.dayOfWeek,
        slotId: s.slotId,
        startTime: s.startTime,
        endTime: s.endTime,
        courseCode: vr.courseCode,
        sectionId: vr.sectionId,
        instructor: vr.instructor,
      });
    }
  }

  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      if (docsToInsert.length > 0) {
        await TimetableEntry.insertMany(docsToInsert, { session, ordered: false });
      }
      await writeAuditLog(
        {
          actorId: adminUser.userId,
          role: adminUser.role,
          action: 'TIMETABLE_BULK_UPLOAD',
          entityType: 'TimetableEntry',
          entityId: originalName || 'bulk-upload',
          ip,
          success: true,
          details: {
            fileName: originalName,
            totalRows: rows.length,
            succeededRows: validRows.length,
            failedRows: errors.length,
            slotsInserted: docsToInsert.length,
            errors,
          },
        },
        session
      );
    });
    cache.invalidate('timetable:');
    return {
      ok: true,
      status: 201,
      data: {
        message: 'Changes Successful',
        totalRows: rows.length,
        succeededCount: validRows.length,
        failedCount: errors.length,
        errors,
      },
    };
  } catch (err) {
    return {
      ok: false,
      status: err.code === 11000 ? 409 : 500,
      error: err.code === 11000 ? 'Room/Timeslot already booked' : 'Update failed. Contact support.',
    };
  } finally {
    await session.endSession();
  }
}

async function getStudentTimetableForAdmin(studentId) {
  const student = await User.findOne({
    userId: studentId,
    role: { $in: [ROLES.STUDENT, ROLES.CR] },
  }).lean();
  if (!student) {
    return { ok: false, status: 404, error: 'Student not found' };
  }
  const timetable = await studentService.viewTimetable(student.sectionId);
  return { ok: true, status: 200, data: { student: { userId: student.userId, name: student.name, sectionId: student.sectionId }, ...timetable } };
}

async function getAuditLogs(filters = {}) {
  const { actorId, action, entityType, startDate, endDate, limit = 100 } = filters;
  const query = {};
  if (actorId) query.actorId = actorId;
  if (action) query.action = action;
  if (entityType) query.entityType = entityType;
  if (startDate || endDate) {
    query.timestamp = {};
    if (startDate) query.timestamp.$gte = new Date(startDate);
    if (endDate) query.timestamp.$lte = new Date(`${endDate}T23:59:59.999Z`);
  }
  return AuditLog.find(query).sort({ timestamp: -1 }).limit(Math.min(500, Number(limit) || 100)).lean();
}

async function createUserAccount(adminUser, payload, { ip } = {}) {
  const { userId, name, email, password, role = ROLES.STUDENT, sectionId, courses = [] } = payload || {};
  if (!userId || !name || !email || !password) {
    return { ok: false, status: 400, error: 'userId, name, email, and password are required' };
  }
  const existing = await User.findOne({ userId });
  if (existing) {
    return { ok: false, status: 409, error: 'User ID already exists' };
  }

  if (role === ROLES.ADMIN) {
    return { ok: false, status: 403, error: 'Admin accounts are hardcoded and cannot be created dynamically.' };
  }
  if (![ROLES.STUDENT, ROLES.CR].includes(role)) {
    return { ok: false, status: 400, error: 'Role must be Student or CR' };
  }
  const section = sectionId && (await Section.findOne({ sectionId: String(sectionId) }).lean());
  if (!section) return { ok: false, status: 400, error: 'Please select a valid Section / Batch' };
  const { program, semester } = section;

  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  let created;
  if (role === ROLES.CR) {
    created = await CR.create({ userId, studentId: userId, crId: userId, name, email, passwordHash, sectionId, representedSectionId: sectionId, program, semester });
    await CRMapping.create({ crId: userId, user: created._id, sectionId, courses: courses.length ? courses : section.courses });
  } else {
    created = await Student.create({ userId, studentId: userId, name, email, passwordHash, sectionId, program, semester });
  }

  await writeAuditLog({
    actorId: adminUser.userId,
    role: adminUser.role,
    action: 'USER_CREATED',
    entityType: 'User',
    entityId: userId,
    after: { userId, role, sectionId },
    ip,
    success: true,
  });

  return { ok: true, status: 201, data: { user: created.login() } };
}

async function promoteStudentToCr(adminUser, userId, sectionId, courses = [], { ip } = {}) {
  const user = await User.findOne({ userId });
  if (!user) return { ok: false, status: 404, error: 'User not found' };
  if (user.role !== ROLES.STUDENT) {
    return { ok: false, status: 400, error: 'Only a student account can be made CR' };
  }
  const targetSection = sectionId || user.sectionId;
  const section = targetSection && (await Section.findOne({ sectionId: String(targetSection) }).lean());
  if (!section) return { ok: false, status: 400, error: 'Please select a valid Section / Batch' };

  await User.collection.updateOne(
    { _id: user._id },
    {
      $set: {
        role: ROLES.CR,
        crId: user.userId,
        sectionId: targetSection,
        representedSectionId: targetSection,
      },
    }
  );

  await CRMapping.findOneAndUpdate(
    { crId: user.userId },
    { $set: { crId: user.userId, user: user._id, sectionId: targetSection, courses: courses.length ? courses : section.courses, active: true } },
    { upsert: true }
  );

  await writeAuditLog({
    actorId: adminUser.userId,
    role: adminUser.role,
    action: 'USER_ASSIGNED_CR',
    entityType: 'User',
    entityId: userId,
    after: { role: ROLES.CR, sectionId: targetSection },
    ip,
    success: true,
  });

  return { ok: true, status: 200, data: { message: 'CR role assigned', userId, sectionId: targetSection } };
}

async function approveBooking(adminUser, bookingId, { ip } = {}) {
  const booking = await MakeupBooking.findOne({ bookingId });
  if (!booking) {
    return { ok: false, status: 404, error: 'Booking not found' };
  }
  if (booking.status === BOOKING_STATUS.CONFIRMED) {
    return { ok: true, status: 200, data: { message: 'Booking is already confirmed', booking: booking.toObject() } };
  }
  if (booking.status !== BOOKING_STATUS.PENDING) {
    return { ok: false, status: 400, error: `Cannot approve booking with status ${booking.status}` };
  }

  booking.status = BOOKING_STATUS.CONFIRMED;
  await booking.save();

  await writeAuditLog({
    actorId: adminUser.userId,
    role: adminUser.role,
    action: 'BOOKING_APPROVED',
    entityType: 'MakeupBooking',
    entityId: booking.bookingId,
    before: { status: BOOKING_STATUS.PENDING },
    after: { status: BOOKING_STATUS.CONFIRMED },
    ip,
    success: true,
  });

  await notificationService.notifyCrBookingDecision(booking, true);
  const notifySummary = await notificationService.notifyBookingConfirmed(booking);
  booking.notifiedCount = notifySummary.notifiedCount;
  booking.totalRecipients = notifySummary.totalRecipients;
  await booking.save();

  return {
    ok: true,
    status: 200,
    data: {
      message: 'Makeup class request approved. CR and section students notified.',
      booking: booking.toObject(),
      notifications: notifySummary,
    },
  };
}

async function rejectBooking(adminUser, bookingId, reason, { ip } = {}) {
  const booking = await MakeupBooking.findOne({ bookingId });
  if (!booking) {
    return { ok: false, status: 404, error: 'Booking not found' };
  }
  if (booking.status !== BOOKING_STATUS.PENDING) {
    return { ok: false, status: 400, error: `Cannot reject booking with status ${booking.status}` };
  }

  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      booking.status = BOOKING_STATUS.REVOKED;
      booking.revokedBy = adminUser.userId;
      booking.revokedAt = new Date();
      booking.reason = reason ? String(reason).trim() : 'Rejected by Admin';
      await booking.save({ session });

      await RoomReservation.deleteMany({ bookingId: booking.bookingId }, { session });

      await writeAuditLog(
        {
          actorId: adminUser.userId,
          role: adminUser.role,
          action: 'BOOKING_REJECTED',
          entityType: 'MakeupBooking',
          entityId: booking.bookingId,
          before: { status: BOOKING_STATUS.PENDING },
          after: { status: BOOKING_STATUS.REVOKED, reason: booking.reason },
          ip,
          success: true,
        },
        session
      );
    });
  } finally {
    await session.endSession();
  }

  await notificationService.notifyCrBookingDecision(booking, false, booking.reason);

  return {
    ok: true,
    status: 200,
    data: {
      message: 'Makeup request rejected and room slot released.',
      booking: booking.toObject(),
    },
  };
}

module.exports = {
  getAdminOverview,
  monitorRequests,
  approveBooking,
  rejectBooking,
  revokeBooking,
  flagBooking,
  updateTimetable,
  bulkUploadTimetable,
  getStudentTimetableForAdmin,
  getAuditLogs,
  createUserAccount,
  promoteStudentToCr,
};
