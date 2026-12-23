const Course = require('../models/Course');
const TimetableEntry = require('../models/TimetableEntry');
const TeacherMakeupRequest = require('../models/TeacherMakeupRequest');
const { BOOKING_STATUS } = require('../config/constants');

const CANCELLED_STATUSES = [BOOKING_STATUS.CANCELLED, BOOKING_STATUS.REVOKED];

/**
 * Add the display fields every role needs, so a booking looks the same
 * wherever it is shown. Sections can have different instructors for the same
 * course, so the section's own timetable wins over the course catalog.
 */
async function enrichBookings(bookings) {
  if (!bookings.length) return [];
  const codes = [...new Set(bookings.map((b) => b.courseCode))];
  const sectionIds = [...new Set(bookings.map((b) => b.sectionId))];
  const [courses, entries] = await Promise.all([
    Course.find({ courseCode: { $in: codes } }).lean(),
    TimetableEntry.find({ courseCode: { $in: codes }, sectionId: { $in: sectionIds } })
      .select('courseCode sectionId instructor')
      .lean(),
  ]);
  const courseMap = new Map(courses.map((c) => [c.courseCode, c]));
  const instructorMap = new Map(entries.map((e) => [`${e.sectionId}:${e.courseCode}`, e.instructor]));

  return bookings.map((b) => ({
    ...b,
    courseTitle: courseMap.get(b.courseCode)?.title || b.courseCode,
    instructorName:
      instructorMap.get(`${b.sectionId}:${b.courseCode}`) || courseMap.get(b.courseCode)?.instructorName || '',
  }));
}

/** Keep the teacher's request in step when its booking is cancelled by anyone. */
async function cancelLinkedTeacherRequest(bookingId, session) {
  await TeacherMakeupRequest.updateMany(
    { bookingId, status: 'Booked' },
    { $set: { status: 'Cancelled' } }
  ).session(session);
}

module.exports = { CANCELLED_STATUSES, enrichBookings, cancelLinkedTeacherRequest };
