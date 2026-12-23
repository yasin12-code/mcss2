const crypto = require('crypto');
const mongoose = require('mongoose');
const Room = require('../models/Room');
const SlotCatalog = require('../models/SlotCatalog');
const TimetableEntry = require('../models/TimetableEntry');
const RoomReservation = require('../models/RoomReservation');
const MakeupBooking = require('../models/MakeupBooking');
const Section = require('../models/Section');
const Course = require('../models/Course');
const CRMapping = require('../models/CRMapping');
const RequestDraft = require('../models/RequestDraft');
const TeacherMakeupRequest = require('../models/TeacherMakeupRequest');
const { BOOKING_STATUS, CR_CANCEL_WINDOW_HOURS, ROLES } = require('../config/constants');
const {
  validateTimeRange,
  isValidDateString,
  isPastDate,
  getDayOfWeekFromDate,
  addDaysToDate,
  getTodayDateString,
  timeToMinutes,
} = require('../utils/time');
const { findIdempotencyRecord, saveIdempotencyRecord } = require('../utils/idempotency');
const { writeAuditLog } = require('../utils/audit');
const notificationService = require('./notificationService');
const { enrichBookings, cancelLinkedTeacherRequest } = require('./bookingView');

async function resolveTargetSlots(start24, end24) {
  const allSlots = await SlotCatalog.find({}).sort({ order: 1 }).lean();
  const sMins = timeToMinutes(start24);
  const eMins = timeToMinutes(end24);

  const matching = allSlots.filter((slot) => {
    const slotS = timeToMinutes(slot.startTime);
    const slotE = timeToMinutes(slot.endTime);
    return slotS >= sMins && slotE <= eMins;
  });

  if (matching.length === 0) {
    // Fallback if non-30-min boundary: overlap check
    return allSlots.filter((slot) => {
      const slotS = timeToMinutes(slot.startTime);
      const slotE = timeToMinutes(slot.endTime);
      return slotS < eMins && slotE > sMins;
    });
  }
  return matching;
}

// Blank means the whole section; null means the value is not a usable head count.
function resolveAttendance(value, section) {
  if (value === undefined || value === null || String(value).trim() === '') {
    return section?.studentCount || 30;
  }
  const count = Number(value);
  return Number.isInteger(count) && count > 0 ? count : null;
}

async function findAvailableRoomsForSlot({ date, slotIds, expectedAttendance }) {
  const dayOfWeek = getDayOfWeekFromDate(date);
  const [rooms, busyTimetable, busyReservations] = await Promise.all([
    Room.find({ active: true, capacity: { $gte: expectedAttendance } })
      .sort({ capacity: 1 })
      .lean(),
    dayOfWeek
      ? TimetableEntry.find({ dayOfWeek, slotId: { $in: slotIds } }).select('roomId').lean()
      : [],
    RoomReservation.find({ date, slotId: { $in: slotIds } }).select('roomId').lean(),
  ]);

  const occupied = new Set([
    ...busyTimetable.map((t) => t.roomId),
    ...busyReservations.map((r) => r.roomId),
  ]);

  return rooms
    .filter((r) => !occupied.has(r.roomId))
    .map((r) => ({
      ...r,
      spareSeats: r.capacity - expectedAttendance,
    }));
}

async function buildNearbySuggestions({ date, start24, end24, expectedAttendance }) {
  const suggestions = [];
  const allSlots = await SlotCatalog.find({}).sort({ order: 1 }).lean();
  const requestedSlots = await resolveTargetSlots(start24, end24);
  const slotCount = Math.max(1, requestedSlots.length);

  // 1. Adjacent slots on the same day
  for (let i = 0; i <= allSlots.length - slotCount; i += 1) {
    const windowSlots = allSlots.slice(i, i + slotCount);
    const wStart = windowSlots[0].startTime;
    const wEnd = windowSlots[windowSlots.length - 1].endTime;
    if (wStart === start24 && wEnd === end24) continue;

    const free = await findAvailableRoomsForSlot({
      date,
      slotIds: windowSlots.map((s) => s.slotId),
      expectedAttendance,
    });
    if (free.length > 0) {
      suggestions.push({
        type: 'adjacent_slot',
        date,
        startTime: wStart,
        endTime: wEnd,
        slotIds: windowSlots.map((s) => s.slotId),
        room: free[0],
      });
      if (suggestions.length >= 3) break;
    }
  }

  // 2. Same time on nearby future days (+1, +2, +3)
  for (let d = 1; d <= 3 && suggestions.length < 5; d += 1) {
    const nextDate = addDaysToDate(date, d);
    const free = await findAvailableRoomsForSlot({
      date: nextDate,
      slotIds: requestedSlots.map((s) => s.slotId),
      expectedAttendance,
    });
    if (free.length > 0) {
      suggestions.push({
        type: 'nearby_day',
        date: nextDate,
        startTime: start24,
        endTime: end24,
        slotIds: requestedSlots.map((s) => s.slotId),
        room: free[0],
      });
    }
  }

  return suggestions;
}

async function requestMakeup(crUser, payload) {
  const {
    courseCode,
    sectionId,
    date,
    startTime,
    endTime,
    expectedAttendance,
    notes = '',
  } = payload || {};

  // Strict validations with exact messages required by Module 3
  if (!courseCode || !String(courseCode).trim()) {
    return { ok: false, status: 400, error: 'Course Required' };
  }

  const targetSectionId = sectionId ? String(sectionId).trim() : crUser.sectionId;
  if (crUser.role === ROLES.CR && targetSectionId !== crUser.sectionId) {
    return { ok: false, status: 403, error: 'Forbidden: CR is not authorized for this section' };
  }

  if (!date || !isValidDateString(String(date)) || isPastDate(String(date))) {
    return { ok: false, status: 400, error: 'Invalid Date' };
  }

  const timeCheck = validateTimeRange(startTime, endTime);
  if (!timeCheck.valid) {
    return { ok: false, status: 400, error: timeCheck.error };
  }

  // Availability is a live read. Replaying a stored answer would show rooms and
  // seats that have since been booked or freed.
  const section = await Section.findOne({ sectionId: targetSectionId }).lean();
  const attendance = resolveAttendance(expectedAttendance, section);
  if (!attendance) {
    return { ok: false, status: 400, error: 'Attendees must be a whole number of at least 1' };
  }
  const course = await Course.findOne({ courseCode: String(courseCode).trim().toUpperCase() }).lean();
  if (!course) {
    return { ok: false, status: 400, error: 'Invalid course code' };
  }

  const targetSlots = await resolveTargetSlots(timeCheck.start24, timeCheck.end24);
  if (targetSlots.length === 0) {
    return { ok: false, status: 400, error: 'No matching time slots found' };
  }
  const slotIds = targetSlots.map((s) => s.slotId);

  const availableRooms = await findAvailableRoomsForSlot({
    date: String(date).trim(),
    slotIds,
    expectedAttendance: attendance,
  });

  let suggestions = [];
  let message = null;
  if (availableRooms.length === 0) {
    message = 'No Available Rooms';
    suggestions = await buildNearbySuggestions({
      date: String(date).trim(),
      start24: timeCheck.start24,
      end24: timeCheck.end24,
      expectedAttendance: attendance,
    });
  }

  const responseBody = {
    courseCode: course.courseCode,
    courseTitle: course.title,
    sectionId: targetSectionId,
    date: String(date).trim(),
    startTime: timeCheck.start24,
    endTime: timeCheck.end24,
    slotIds,
    expectedAttendance: attendance,
    notes,
    availableRooms,
    suggestions,
    message,
  };

  return { ok: true, status: 200, data: responseBody };
}

async function bookMakeup(crUser, payload, { idempotencyKey, ip } = {}) {
  const {
    courseCode,
    sectionId,
    roomId,
    date,
    startTime,
    endTime,
    expectedAttendance,
    notes = '',
  } = payload || {};

  if (!idempotencyKey) {
    return { ok: false, status: 400, error: 'Idempotency-Key header is required' };
  }

  const existingIdem = await findIdempotencyRecord(idempotencyKey, crUser.userId, 'POST:/api/cr/bookings');
  if (existingIdem) {
    return {
      ok: existingIdem.statusCode < 400,
      status: existingIdem.statusCode,
      data: existingIdem.responseBody,
      error: existingIdem.responseBody?.error,
      idempotentHit: true,
    };
  }

  if (!courseCode || !String(courseCode).trim()) {
    return { ok: false, status: 400, error: 'Course Required' };
  }

  const targetSectionId = sectionId ? String(sectionId).trim() : crUser.sectionId;
  if (crUser.role === ROLES.CR && targetSectionId !== crUser.sectionId) {
    return { ok: false, status: 403, error: 'Forbidden: CR is not authorized for this section' };
  }

  if (!date || !isValidDateString(String(date)) || isPastDate(String(date))) {
    return { ok: false, status: 400, error: 'Invalid Date' };
  }

  const timeCheck = validateTimeRange(startTime, endTime);
  if (!timeCheck.valid) {
    return { ok: false, status: 400, error: timeCheck.error };
  }

  const targetSlots = await resolveTargetSlots(timeCheck.start24, timeCheck.end24);
  if (targetSlots.length === 0) {
    return { ok: false, status: 400, error: 'Invalid Time Format' };
  }
  const slotIds = targetSlots.map((s) => s.slotId);
  const section = await Section.findOne({ sectionId: targetSectionId }).lean();
  const attendance = resolveAttendance(expectedAttendance, section);
  if (!attendance) {
    return { ok: false, status: 400, error: 'Attendees must be a whole number of at least 1' };
  }

  const room = await Room.findOne({ roomId, active: true }).lean();
  if (!room) {
    return { ok: false, status: 404, error: 'Room not found' };
  }
  if (room.capacity < attendance) {
    return { ok: false, status: 400, error: 'Room capacity exceeds' };
  }

  // CR books directly as Confirmed (Admin is not involved in makeup bookings)
  const initialStatus = BOOKING_STATUS.CONFIRMED;
  const responseMessage = 'Booking Successful';

  const dayOfWeek = getDayOfWeekFromDate(String(date).trim());
  const bookingId = `BK-${crypto.randomInt(1000, 9999)}-${Date.now().toString().slice(-4)}`;

  const session = await mongoose.startSession();
  let createdBooking = null;

  try {
    await session.withTransaction(async () => {
      // 1. Re-check recurring timetable inside transaction
      if (dayOfWeek) {
        const timetableConflict = await TimetableEntry.findOne({
          roomId,
          dayOfWeek,
          slotId: { $in: slotIds },
        }).session(session);
        if (timetableConflict) {
          const err = new Error('Slot unavailable. Please select another option.');
          err.statusCode = 409;
          throw err;
        }
      }

      // 2. Insert RoomReservation docs (unique compound index enforces no overlap!)
      const reservationDocs = slotIds.map((slotId) => ({
        roomId,
        date: String(date).trim(),
        slotId,
        bookingId,
        sectionId: targetSectionId,
      }));
      await RoomReservation.insertMany(reservationDocs, { session });

      // 3. Create MakeupBooking
      const [booking] = await MakeupBooking.create(
        [
          {
            bookingId,
            courseCode: String(courseCode).trim().toUpperCase(),
            sectionId: targetSectionId,
            roomId,
            date: String(date).trim(),
            slotIds,
            startTime: timeCheck.start24,
            endTime: timeCheck.end24,
            crId: crUser.crId || crUser.userId,
            crName: crUser.name,
            expectedAttendance: attendance,
            notes,
            status: initialStatus,
            idempotencyKey,
          },
        ],
        { session }
      );
      createdBooking = booking;

      // 4. Write AuditLog inside transaction
      await writeAuditLog(
        {
          actorId: crUser.userId,
          role: crUser.role,
          action: 'BOOKING_CREATED',
          entityType: 'MakeupBooking',
          entityId: bookingId,
          after: {
            bookingId,
            courseCode: booking.courseCode,
            sectionId: targetSectionId,
            roomId,
            date: booking.date,
            startTime: booking.startTime,
            endTime: booking.endTime,
          },
          ip,
          success: true,
        },
        session
      );

      // 5. Save idempotency record inside transaction
      const responsePayload = {
        message: responseMessage,
        booking: booking.toObject(),
      };
      await saveIdempotencyRecord(
        {
          key: idempotencyKey,
          actorId: crUser.userId,
          endpoint: 'POST:/api/cr/bookings',
          statusCode: 201,
          responseBody: responsePayload,
        },
        session
      );
    });
  } catch (err) {
    if (err.code === 11000 || err.statusCode === 409) {
      return {
        ok: false,
        status: 409,
        error: 'Slot unavailable. Please select another option.',
      };
    }
    return {
      ok: false,
      status: err.statusCode || 500,
      error: 'Booking failed. Try again.',
    };
  } finally {
    await session.endSession();
  }

  // If this booking fulfills a TeacherMakeupRequest, mark it Booked
  if (payload?.teacherRequestId) {
    await TeacherMakeupRequest.findOneAndUpdate(
      { requestId: payload.teacherRequestId, sectionId: targetSectionId },
      { $set: { status: 'Booked', bookingId: createdBooking.bookingId } }
    );
  }

  // Trigger Module 5 Notifications outside transaction (booking stays Confirmed even if email fails)
  const notifySummary = await notificationService.notifyBookingConfirmed(createdBooking);
  createdBooking.notifiedCount = notifySummary.notifiedCount;
  createdBooking.totalRecipients = notifySummary.totalRecipients;
  await createdBooking.save();

  return {
    ok: true,
    status: 201,
    data: {
      message: responseMessage,
      booking: (await enrichBookings([createdBooking.toObject()]))[0],
      notifications: notifySummary,
    },
  };
}

async function cancelOwnBooking(crUser, bookingId, { ip } = {}) {
  const booking = await MakeupBooking.findOne({ bookingId });
  if (!booking) {
    return { ok: false, status: 404, error: 'Booking not found' };
  }
  if (booking.crId !== (crUser.crId || crUser.userId) && booking.sectionId !== crUser.sectionId) {
    return { ok: false, status: 403, error: 'Forbidden' };
  }
  if (booking.status !== BOOKING_STATUS.CONFIRMED) {
    return { ok: false, status: 400, error: `Booking is already ${booking.status}` };
  }

  if (booking.date < getTodayDateString()) {
    return { ok: false, status: 400, error: 'This class has already taken place and cannot be cancelled.' };
  }

  const hoursElapsed = (Date.now() - new Date(booking.createdAt).getTime()) / (1000 * 60 * 60);
  if (hoursElapsed > CR_CANCEL_WINDOW_HOURS) {
    return {
      ok: false,
      status: 403,
      error: `Cancellation window (${CR_CANCEL_WINDOW_HOURS}h) has passed. Contact Admin to revoke.`,
    };
  }

  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const before = booking.toObject();
      booking.status = BOOKING_STATUS.CANCELLED;
      booking.reason = 'Cancelled by CR';
      await booking.save({ session });
      await RoomReservation.deleteMany({ bookingId: booking.bookingId }).session(session);
      await cancelLinkedTeacherRequest(booking.bookingId, session);
      await writeAuditLog(
        {
          actorId: crUser.userId,
          role: crUser.role,
          action: 'BOOKING_CANCELLED_BY_CR',
          entityType: 'MakeupBooking',
          entityId: booking.bookingId,
          before: { status: before.status },
          after: { status: booking.status },
          ip,
          success: true,
        },
        session
      );
    });
  } finally {
    await session.endSession();
  }

  await notificationService.notifyBookingRevoked(booking, 'Cancelled by Class Representative');
  return { ok: true, status: 200, data: { message: 'Booking cancelled', booking: booking.toObject() } };
}

async function getCrBookings(crUser) {
  const [bookings, section, courses, crMapping, teacherRequests] = await Promise.all([
    MakeupBooking.find({ sectionId: crUser.sectionId }).sort({ date: -1, startTime: 1 }).lean(),
    Section.findOne({ sectionId: crUser.sectionId }).lean(),
    Course.find({}).lean(),
    CRMapping.findOne({ crId: crUser.crId || crUser.userId }).lean(),
    TeacherMakeupRequest.find({ sectionId: crUser.sectionId }).sort({ createdAt: -1 }).lean(),
  ]);
  const today = getTodayDateString();
  const cancelCutoff = Date.now() - CR_CANCEL_WINDOW_HOURS * 60 * 60 * 1000;
  const enriched = (await enrichBookings(bookings)).map((b) => ({
    ...b,
    canCancel:
      b.status === BOOKING_STATUS.CONFIRMED &&
      b.date >= today &&
      new Date(b.createdAt).getTime() >= cancelCutoff,
  }));
  return {
    bookings: enriched,
    section,
    cancelWindowHours: CR_CANCEL_WINDOW_HOURS,
    teacherRequests,
    courses: crMapping?.courses?.length
      ? courses.filter((c) => crMapping.courses.includes(c.courseCode))
      : courses,
  };
}

async function saveDraft(crUser, payload) {
  const draft = await RequestDraft.create({
    crId: crUser.crId || crUser.userId,
    sectionId: crUser.sectionId,
    courseCode: payload.courseCode || '',
    date: payload.date || '',
    startTime: payload.startTime || '',
    endTime: payload.endTime || '',
    expectedAttendance: Number(payload.expectedAttendance) || 40,
    notes: payload.notes || '',
    errorReason: payload.errorReason || '',
  });
  return draft.toObject();
}

async function getDrafts(crUser) {
  return RequestDraft.find({ crId: crUser.crId || crUser.userId }).sort({ createdAt: -1 }).lean();
}

module.exports = {
  requestMakeup,
  bookMakeup,
  cancelOwnBooking,
  getCrBookings,
  saveDraft,
  getDrafts,
  resolveTargetSlots,
};
