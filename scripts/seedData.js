const bcrypt = require('bcryptjs');
const { BCRYPT_ROUNDS, DAY_START, DAY_END } = require('../config/constants');
const { User, Student, CR, Teacher, Admin } = require('../models/User');
const CRMapping = require('../models/CRMapping');
const Section = require('../models/Section');
const Course = require('../models/Course');
const Room = require('../models/Room');
const SlotCatalog = require('../models/SlotCatalog');
const TimetableEntry = require('../models/TimetableEntry');
const MakeupBooking = require('../models/MakeupBooking');
const RoomReservation = require('../models/RoomReservation');
const Notification = require('../models/Notification');
const AuditLog = require('../models/AuditLog');
const FailedNotification = require('../models/FailedNotification');
const RequestDraft = require('../models/RequestDraft');
const IdempotencyRecord = require('../models/IdempotencyRecord');
const EmailLog = require('../models/EmailLog');
const { timeToMinutes } = require('../utils/time');
const {
  EXCEL_SECTIONS,
  EXCEL_ROOMS,
  EXCEL_COURSES,
  EXCEL_TIMETABLE_BLOCKS,
} = require('./excelTimetableData');

function generateSlotCatalog() {
  const slots = [];
  const start = timeToMinutes(DAY_START);
  const end = timeToMinutes(DAY_END);
  let order = 1;
  for (let m = start; m + 30 <= end; m += 30) {
    const sh = String(Math.floor(m / 60)).padStart(2, '0');
    const sm = String(m % 60).padStart(2, '0');
    const eh = String(Math.floor((m + 30) / 60)).padStart(2, '0');
    const em = String((m + 30) % 60).padStart(2, '0');
    slots.push({
      slotId: `S${String(order).padStart(2, '0')}`,
      startTime: `${sh}:${sm}`,
      endTime: `${eh}:${em}`,
      order,
    });
    order += 1;
  }
  return slots;
}

async function seedDatabase({ clear = true, quiet = false } = {}) {
  if (clear) {
    await Promise.all([
      User.deleteMany({}),
      CRMapping.deleteMany({}),
      Section.deleteMany({}),
      Course.deleteMany({}),
      Room.deleteMany({}),
      SlotCatalog.deleteMany({}),
      TimetableEntry.deleteMany({}),
      MakeupBooking.deleteMany({}),
      RoomReservation.deleteMany({}),
      Notification.deleteMany({}),
      AuditLog.deleteMany({}),
      FailedNotification.deleteMany({}),
      RequestDraft.deleteMany({}),
      IdempotencyRecord.deleteMany({}),
      EmailLog.deleteMany({}),
    ]);
  }

  const slots = generateSlotCatalog();
  await SlotCatalog.insertMany(slots);

  // Courses & Instructors exclusively from CS_Timetable_Fall_2026-V3.xlsx
  await Course.insertMany(EXCEL_COURSES);

  // Map each Excel section to its exact courses from EXCEL_TIMETABLE_BLOCKS
  const excelSectionCourses = {};
  for (const blk of EXCEL_TIMETABLE_BLOCKS) {
    if (!excelSectionCourses[blk.sectionId]) excelSectionCourses[blk.sectionId] = new Set();
    excelSectionCourses[blk.sectionId].add(blk.courseCode);
  }
  const sectionsData = EXCEL_SECTIONS.map((s) => ({
    ...s,
    courses: Array.from(excelSectionCourses[s.sectionId] || []),
  }));
  await Section.insertMany(sectionsData);

  // Rooms & Labs exclusively from CS_Timetable_Fall_2026-V3.xlsx
  await Room.insertMany(EXCEL_ROOMS);

  const adminHash = await bcrypt.hash('Admin@1234', BCRYPT_ROUNDS);

  // Only the hardcoded Administrator account is seeded; all Student/CR/Teacher accounts are created via Sign Up + Admin Approval
  await Admin.create({
    userId: 'ADM-001',
    adminId: 'ADM-001',
    name: 'Dr. Bilal Ahmad Khan',
    email: 'gamemaker4681@gmail.com',
    passwordHash: adminHash,
    designation: 'Batch Coordinator',
    mfaEnabled: false,
    approvalStatus: 'Approved',
    active: true,
  });

  // Weekly Timetable exclusively from CS_Timetable_Fall_2026-V3.xlsx
  const slotByStart = Object.fromEntries(slots.map((s) => [s.startTime, s]));
  const timetableEntries = [];
  const seenSlots = new Set();

  for (const block of EXCEL_TIMETABLE_BLOCKS) {
    const startMins = timeToMinutes(block.startTime);
    const endMins = timeToMinutes(block.endTime);
    for (let m = startMins; m < endMins; m += 30) {
      const hh = String(Math.floor(m / 60)).padStart(2, '0');
      const mm = String(m % 60).padStart(2, '0');
      const slot = slotByStart[`${hh}:${mm}`];
      if (slot) {
        const key = `${block.roomId}:${block.dayOfWeek}:${slot.slotId}`;
        if (!seenSlots.has(key)) {
          seenSlots.add(key);
          timetableEntries.push({
            roomId: block.roomId,
            dayOfWeek: block.dayOfWeek,
            slotId: slot.slotId,
            startTime: slot.startTime,
            endTime: slot.endTime,
            courseCode: block.courseCode,
            sectionId: block.sectionId,
            instructor: block.instructor,
          });
        }
      }
    }
  }
  await TimetableEntry.insertMany(timetableEntries);

  if (!quiet) {
    console.log('\n=== MCSS Fall 2026 Seed Completed (Admin Only + Excel Timetable) ===');
    console.log('Admin Credentials (Hardcoded):');
    console.log('  Admin : ADM-001 / Admin@1234\n');
  }
}

module.exports = { seedDatabase, generateSlotCatalog };
