const TimetableEntry = require('../models/TimetableEntry');
const MakeupBooking = require('../models/MakeupBooking');
const Course = require('../models/Course');
const Section = require('../models/Section');
const cache = require('../utils/cache');
const { CANCELLED_STATUSES, enrichBookings } = require('./bookingView');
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
  // Entries from several rooms and sections can interleave, so track the open
  // block for each class instead of only looking at the previous entry.
  const openBlocks = new Map();
  for (const e of sorted) {
    const key = [e.dayOfWeek, e.roomId, e.courseCode, e.sectionId].join('|');
    const open = openBlocks.get(key);
    if (open && open.endTime === e.startTime) {
      open.endTime = e.endTime;
      open.slotIds.push(e.slotId);
    } else {
      const block = {
        dayOfWeek: e.dayOfWeek,
        startTime: e.startTime,
        endTime: e.endTime,
        roomId: e.roomId,
        courseCode: e.courseCode,
        sectionId: e.sectionId,
        instructor: e.instructor,
        slotIds: [e.slotId],
      };
      blocks.push(block);
      openBlocks.set(key, block);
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
    return { makeups: [], cancelled: [], message: 'No makeup classes scheduled.' };
  }

  const today = getTodayDateString();
  const query = {
    sectionId,
    status: BOOKING_STATUS.CONFIRMED,
  };
  if (upcomingOnly) {
    query.date = { $gte: today };
  }

  const [bookings, cancelledBookings] = await Promise.all([
    MakeupBooking.find(query).sort({ date: 1, startTime: 1 }).lean(),
    MakeupBooking.find({ sectionId, status: { $in: CANCELLED_STATUSES }, date: { $gte: today } })
      .sort({ date: 1, startTime: 1 })
      .lean(),
  ]);
  const [makeups, cancelled] = await Promise.all([
    enrichBookings(bookings),
    enrichBookings(cancelledBookings),
  ]);

  return {
    makeups,
    cancelled,
    message: makeups.length === 0 ? 'No makeup classes scheduled.' : null,
  };
}

module.exports = { viewTimetable, checkMakeup, groupTimetableBlocks };
