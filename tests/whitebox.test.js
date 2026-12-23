const { startTestDb, stopTestDb } = require('./setupDb');
const { seedDatabase } = require('../scripts/seedData');
const { User, Student, CR, Teacher, Admin } = require('../models/User');
const authService = require('../services/authService');
const studentService = require('../services/studentService');
const crService = require('../services/crService');
const adminService = require('../services/adminService');
const { addDaysToDate, getTodayDateString } = require('../utils/time');

describe('White-Box Unit Tests: Inheritance, Associations & Service Functions', () => {
  beforeAll(async () => {
    await startTestDb();
    await seedDatabase({ clear: true, quiet: true });

    await authService.registerUser({
      userId: '240201094',
      name: 'Muhammad Sabih',
      email: 'm.sabihapple@gmail.com',
      password: 'Student@123',
      role: 'student',
      sectionId: 'SE-02',
    });
    await authService.registerUser({
      userId: 'CR-240201046',
      name: 'Ghulam Yasin',
      email: 'ghulamyasin2004@gmail.com',
      password: 'Cr@123456',
      role: 'cr',
      sectionId: 'SE-02',
    });
    await authService.registerUser({
      userId: 'TCH-TALHA',
      name: 'Mr. Mian Muhammad Talha',
      email: 'talha@mcss.edu.pk',
      password: 'Teacher@123',
      role: 'teacher',
      department: 'Computing',
    });

    await User.updateMany(
      { userId: { $in: ['240201094', 'CR-240201046', 'TCH-TALHA'] } },
      { $set: { approvalStatus: 'Approved', active: true } }
    );
  });

  afterAll(async () => {
    await stopTestDb();
  });

  test('Inheritance: Student, CR, Teacher, and Admin inherit User attributes and override login()', async () => {
    const student = await Student.findOne({ userId: '240201094' });
    const cr = await CR.findOne({ userId: 'CR-240201046' });
    const teacher = await Teacher.findOne({ userId: 'TCH-TALHA' });
    const admin = await Admin.findOne({ userId: 'ADM-001' });

    expect(student).toBeInstanceOf(User);
    expect(cr).toBeInstanceOf(User);
    expect(teacher).toBeInstanceOf(User);
    expect(admin).toBeInstanceOf(User);

    expect(cr.studentId).toBe('CR-240201046');
    expect(cr.sectionId).toBe('SE-02');
    expect(cr.crId).toBe('CR-240201046');

    expect(student.login().dashboardRoute).toBe('/student-dashboard.html');
    expect(cr.login().dashboardRoute).toBe('/cr-my-bookings.html');
    expect(teacher.login().dashboardRoute).toBe('/teacher-dashboard.html');
    expect(admin.login().dashboardRoute).toBe('/admin-dashboard.html');
  });

  test('Student.viewTimetable and Student.checkMakeup return section-scoped Excel data', async () => {
    const tt = await studentService.viewTimetable('SE-02');
    expect(tt.blocks.length).toBeGreaterThan(0);
    expect(tt.blocks.every((b) => b.sectionId === 'SE-02')).toBe(true);

    const mkEmpty = await studentService.checkMakeup('SE-02');
    expect(mkEmpty.makeups.length).toBe(0);
    expect(mkEmpty.message).toBe('No makeup classes scheduled.');
  });

  test('CR.requestMakeup & CR.bookMakeup create Confirmed booking and update status', async () => {
    const cr = await CR.findOne({ userId: 'CR-240201046' });
    const futureDate = addDaysToDate(getTodayDateString(), 10);

    const lookup = await crService.requestMakeup(cr, {
      courseCode: 'CS-102',
      sectionId: 'SE-02',
      date: futureDate,
      startTime: '14:00',
      endTime: '15:00',
      expectedAttendance: 45,
    });
    expect(lookup.ok).toBe(true);
    expect(lookup.data.availableRooms.length).toBeGreaterThan(0);

    const chosenRoom = lookup.data.availableRooms[0].roomId;
    const bookRes = await crService.bookMakeup(
      cr,
      {
        courseCode: 'CS-102',
        sectionId: 'SE-02',
        roomId: chosenRoom,
        date: futureDate,
        startTime: '14:00',
        endTime: '15:00',
        expectedAttendance: 45,
        notes: 'Whitebox test booking',
      },
      { idempotencyKey: `wb-${Date.now()}` }
    );
    expect(bookRes.ok).toBe(true);
    expect(bookRes.data.booking.status).toBe('Confirmed');

    const mk = await studentService.checkMakeup('SE-02');
    expect(mk.makeups.length).toBeGreaterThanOrEqual(1);
    expect(mk.makeups.every((m) => m.status === 'Confirmed')).toBe(true);
  });

  test('Admin.monitorRequests & Admin.updateTimetable work end-to-end', async () => {
    const admin = await Admin.findOne({ userId: 'ADM-001' });
    const monitored = await adminService.monitorRequests({ sectionId: 'SE-02' });
    expect(monitored.bookings.length).toBeGreaterThanOrEqual(1);

    // CS-04-A has 45 students; CL Lab 1 has 50 capacity, try exceeding via a 25-seat or invalid room test:
    // Let's test duplicate timetable conflict on Monday 08:30 in CL Lab 2 (occupied by CS-102L)
    const dupRes = await adminService.updateTimetable(admin, 'add', {
      roomId: 'CL Lab 2',
      dayOfWeek: 'Monday',
      startTime: '08:30',
      endTime: '09:30',
      courseCode: 'CS-101L',
      sectionId: 'SE-02',
    });
    expect(dupRes.ok).toBe(false);
    expect(dupRes.error).toBe('Room/Timeslot already booked');
  });
});
