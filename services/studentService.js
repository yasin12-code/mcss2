const TimetableEntry = require('../models/TimetableEntry');
const MakeupBooking = require('../models/MakeupBooking');
const Course = require('../models/Course');
const Section = require('../models/Section');
const cache = require('../utils/cache');
const { BOOKING_STATUS, WEEKDAYS } = require('../config/constants');
const { getTodayDateString } = require('../utils/time');

function groupTimetableBlocks(entries) {
  // Merge consecutive 30-min slots of the same course/room/day into display blocks
  const sorted = [...entries].sort((a, b) => {
    const d = WEEKDAYS.indexOf(a.dayOfWeek) - WEEKDAYS.indexOf(b.dayOfWeek);
    if (d !== 0) return d;
    return a.startTime.localeCompare(b.startTime);
  });

  const blocks = [];
  for (const e of sorted) {
    const prev = blocks[blocks.length - 1];
    if (
      prev &&
      prev.dayOfWeek === e.dayOfWeek &&
      prev.roomId === e.roomId &&
      prev.courseCode === e.courseCode &&
      prev.sectionId === e.sectionId &&
      prev.endTime === e.startTime
    ) {
      prev.endTime = e.endTime;
      prev.slotIds.push(e.slotId);
    } else {
      blocks.push({
        dayOfWeek: e.dayOfWeek,
        startTime: e.startTime,
        endTime: e.endTime,
        roomId: e.roomId,
        courseCode: e.courseCode,
        sectionId: e.sectionId,
        instructor: e.instructor,
        slotIds: [e.slotId],
      });
    }
  }
  return blocks;
}

async function viewTimetable(sectionId) {
  if (!sectionId) {
    return { entries: [], blocks: [], message: 'No timetable available.' };
  }

  const cacheKey = `timetable:${sectionId}`;
  const cached = cache.get(cacheKey);
  if (cached) {
    return cached;
  }

  const [entries, courses, section] = await Promise.all([
    TimetableEntry.find({ sectionId }).sort({ startTime: 1 }).lean(),
    Course.find({}).lean(),
    Section.findOne({ sectionId }).lean(),
  ]);

  if (!entries || entries.length === 0) {
    const emptyResult = {
      sectionId,
      section,
      entries: [],
      blocks: [],
      message: 'No timetable available.',
    };
    cache.set(cacheKey, emptyResult);
    return emptyResult;
  }

  const courseMap = Object.fromEntries(courses.map((c) => [c.courseCode, c]));
  const blocks = groupTimetableBlocks(entries).map((b) => ({
    ...b,
    courseTitle: courseMap[b.courseCode]?.title || b.courseCode,
  }));

  const result = {
    sectionId,
    section,
    entries,
    blocks,
    message: null,
  };
  cache.set(cacheKey, result);
  return result;
}

async function checkMakeup(sectionId, { upcomingOnly = false } = {}) {
  if (!sectionId) {
    return { makeups: [], message: 'No makeup classes scheduled.' };
  }

  const query = {
    sectionId,
    status: BOOKING_STATUS.CONFIRMED,
  };
  if (upcomingOnly) {
    query.date = { $gte: getTodayDateString() };
  }

  const [bookings, courses] = await Promise.all([
    MakeupBooking.find(query).sort({ date: 1, startTime: 1 }).lean(),
    Course.find({}).lean(),
  ]);

  if (!bookings || bookings.length === 0) {
    return { makeups: [], message: 'No makeup classes scheduled.' };
  }

  const courseMap = Object.fromEntries(courses.map((c) => [c.courseCode, c]));
  const makeups = bookings.map((b) => ({
    ...b,
    courseTitle: courseMap[b.courseCode]?.title || b.courseCode,
    instructorName: courseMap[b.courseCode]?.instructorName || '',
  }));

  return { makeups, message: null };
}

module.exports = { viewTimetable, checkMakeup, groupTimetableBlocks };
