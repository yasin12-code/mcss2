const crypto = require('crypto');
const express = require('express');
const { authenticate } = require('../middleware/auth');
const { requireRole } = require('../middleware/rbac');
const TimetableEntry = require('../models/TimetableEntry');
const MakeupBooking = require('../models/MakeupBooking');
const TeacherMakeupRequest = require('../models/TeacherMakeupRequest');
const Notification = require('../models/Notification');
const { User } = require('../models/User');
const Section = require('../models/Section');
const Room = require('../models/Room');
const Course = require('../models/Course');
const { groupTimetableBlocks } = require('../services/studentService');
const { CANCELLED_STATUSES, enrichBookings } = require('../services/bookingView');
const { BOOKING_STATUS, ROLES } = require('../config/constants');
const { getTodayDateString, validateTimeRange, isValidDateString, isPastDate, formatTime12h, getDayOfWeekFromDate } = require('../utils/time');
const { sendFastEmail } = require('../utils/mailer');

const router = express.Router();
const toRegex = (text) => new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
router.use(authenticate);

router.get('/', requireRole(ROLES.TEACHER, ROLES.ADMIN), async (req, res, next) => {
  try {
    const { sectionId, dayOfWeek, roomId, instructor } = req.query || {};
    const role = req.user.role;
    const isSectionLocked = role === 'student' || role === 'cr';

    if (isSectionLocked && sectionId && String(sectionId).trim() !== req.user.sectionId) {
      return res.status(403).json({
        error: 'Forbidden: You can only view the schedule of your enrolled section',
      });
    }

    const effectiveSectionId = isSectionLocked
      ? req.user.sectionId
      : (sectionId ? String(sectionId).trim() : '');

    const ttQuery = {};
    if (effectiveSectionId) ttQuery.sectionId = effectiveSectionId;
    if (dayOfWeek) ttQuery.dayOfWeek = String(dayOfWeek).trim();
    if (roomId) ttQuery.roomId = String(roomId).trim();
    if (instructor) ttQuery.instructor = toRegex(String(instructor).trim());

    if (role === 'teacher') {
      const nameRegex = toRegex(req.user.name);
      const coursesTaught = Array.isArray(req.user.coursesTaught) ? req.user.coursesTaught : [];
      ttQuery.$or = coursesTaught.length > 0
        ? [{ instructor: nameRegex }, { courseCode: { $in: coursesTaught } }]
        : [{ instructor: nameRegex }];
    }

    const mkQuery = {
      status: { $in: [BOOKING_STATUS.CONFIRMED, ...CANCELLED_STATUSES] },
      date: { $gte: getTodayDateString() },
    };
    if (effectiveSectionId) mkQuery.sectionId = effectiveSectionId;
    if (roomId) mkQuery.roomId = String(roomId).trim();

    const sectionFilter = isSectionLocked ? { sectionId: req.user.sectionId } : {};

    const [entries, makeups, sections, rooms, courses] = await Promise.all([
      TimetableEntry.find(ttQuery).sort({ startTime: 1 }).lean(),
      MakeupBooking.find(mkQuery).sort({ date: 1, startTime: 1 }).lean(),
      Section.find(sectionFilter).sort({ semester: 1, sectionId: 1 }).lean(),
      Room.find({}).sort({ roomId: 1 }).lean(),
      Course.find({}).sort({ courseCode: 1 }).lean(),
    ]);

    const courseMap = Object.fromEntries(courses.map((c) => [c.courseCode, c]));
    const blocks = groupTimetableBlocks(entries).map((b) => ({
      ...b,
      courseTitle: courseMap[b.courseCode]?.title || b.courseCode,
    }));

    const instructorRegex = instructor && toRegex(String(instructor).trim());
    const visible = (await enrichBookings(makeups)).filter(
      (m) =>
        (!instructorRegex || instructorRegex.test(m.instructorName)) &&
        (!dayOfWeek || getDayOfWeekFromDate(m.date) === ttQuery.dayOfWeek)
    );

    const instructors = Array.from(
      new Set(
        courses
          .map((c) => c.instructorName)
          .filter((n) => n && n !== 'HUM')
      )
    ).sort();

    return res.status(200).json({
      blocks,
      makeups: visible.filter((m) => m.status === BOOKING_STATUS.CONFIRMED),
      cancelled: visible.filter((m) => m.status !== BOOKING_STATUS.CONFIRMED),
      sections,
      rooms,
      courses,
      instructors,
    });
  } catch (err) {
    return next(err);
  }
});

router.get('/teacher/me', requireRole(ROLES.TEACHER), async (req, res, next) => {
  try {
    const nameRegex = toRegex(req.user.name);
    const coursesTaught = Array.isArray(req.user.coursesTaught) ? req.user.coursesTaught : [];

    const ttQuery = coursesTaught.length > 0
      ? { $or: [{ instructor: nameRegex }, { courseCode: { $in: coursesTaught } }] }
      : { instructor: nameRegex };

    const [entries, courses, sections, requests] = await Promise.all([
      TimetableEntry.find(ttQuery).sort({ startTime: 1 }).lean(),
      Course.find({}).sort({ courseCode: 1 }).lean(),
      Section.find({}).sort({ semester: 1, sectionId: 1 }).lean(),
      TeacherMakeupRequest.find({ teacherId: req.user.userId }).sort({ createdAt: -1 }).lean(),
    ]);

    const courseMap = Object.fromEntries(courses.map((c) => [c.courseCode, c]));
    const blocks = groupTimetableBlocks(entries).map((b) => ({
      ...b,
      courseTitle: courseMap[b.courseCode]?.title || b.courseCode,
    }));

    const relevantCodes = Array.from(new Set([...coursesTaught, ...blocks.map((b) => b.courseCode)]));
    // Other instructors teach the same course to other sections, so match the pair.
    const taught = new Set(blocks.map((b) => `${b.sectionId}:${b.courseCode}`));
    const requested = new Set(requests.map((r) => r.bookingId).filter(Boolean));
    // Requests whose booking was cancelled before statuses were kept in step.
    const cancelledIds = new Set(
      await MakeupBooking.distinct('bookingId', {
        bookingId: { $in: [...requested] },
        status: { $in: CANCELLED_STATUSES },
      })
    );
    const upcoming = await MakeupBooking.find({
      $or: [{ courseCode: { $in: relevantCodes } }, { bookingId: { $in: [...requested] } }],
      status: { $in: [BOOKING_STATUS.CONFIRMED, ...CANCELLED_STATUSES] },
      date: { $gte: getTodayDateString() },
    })
      .sort({ date: 1, startTime: 1 })
      .lean();
    const mine = (await enrichBookings(upcoming)).filter(
      (m) =>
        taught.has(`${m.sectionId}:${m.courseCode}`) ||
        coursesTaught.includes(m.courseCode) ||
        requested.has(m.bookingId)
    );

    return res.status(200).json({
      blocks,
      makeups: mine.filter((m) => m.status === BOOKING_STATUS.CONFIRMED),
      cancelled: mine.filter((m) => m.status !== BOOKING_STATUS.CONFIRMED),
      courses: relevantCodes.map((code) => courseMap[code]).filter(Boolean),
      allCourses: courses,
      sections,
      requests: requests.map((r) => (cancelledIds.has(r.bookingId) ? { ...r, status: 'Cancelled' } : r)),
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/teacher/request-makeup', requireRole(ROLES.TEACHER), async (req, res, next) => {
  try {
    const { courseCode, sectionId, preferredDate, startTime, endTime, notes = '' } = req.body || {};
    if (!courseCode || !sectionId) {
      return res.status(400).json({ error: 'Course and Section are required' });
    }
    if (!preferredDate || !isValidDateString(String(preferredDate)) || isPastDate(String(preferredDate))) {
      return res.status(400).json({ error: 'Invalid Date' });
    }
    const timeCheck = validateTimeRange(startTime, endTime);
    if (!timeCheck.valid) {
      return res.status(400).json({ error: timeCheck.error });
    }

    const cleanSection = String(sectionId).trim();
    const cleanCourse = String(courseCode).trim().toUpperCase();
    const requestId = `TR-${crypto.randomInt(1000, 9999)}-${Date.now().toString().slice(-4)}`;

    const doc = await TeacherMakeupRequest.create({
      requestId,
      teacherId: req.user.userId,
      teacherName: req.user.name,
      teacherEmail: req.user.email || '',
      courseCode: cleanCourse,
      sectionId: cleanSection,
      preferredDate: String(preferredDate).trim(),
      startTime: timeCheck.start24,
      endTime: timeCheck.end24,
      notes: String(notes || '').trim(),
      status: 'Pending',
    });

    const crs = await User.find({ role: ROLES.CR, sectionId: cleanSection, active: true })
      .select('userId email name')
      .lean();
    const timeLabel = `${formatTime12h(timeCheck.start24)} - ${formatTime12h(timeCheck.end24)}`;
    const title = `Teacher Makeup Request (${cleanCourse})`;
    const message = `${req.user.name} requested you to book a makeup class for ${cleanCourse} (${cleanSection}) on ${preferredDate} (${timeLabel}).${notes ? ` Notes: ${notes}` : ''}`;

    for (const cr of crs) {
      await Notification.create({
        userId: cr.userId,
        type: 'teacher_request',
        title,
        message,
        read: false,
      });
      if (cr.email) {
        sendFastEmail({
          to: cr.email,
          subject: `[MCSS] ${title}`,
          text: message,
          html: `<p><strong>${title}</strong></p><p>${message}</p>`,
          category: 'teacher_request',
        });
      }
    }

    return res.status(201).json({
      message: `Makeup request sent to ${cleanSection} CR (${crs.length} CR notified).`,
      request: doc.toObject(),
    });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
