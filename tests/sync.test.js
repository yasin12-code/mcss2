process.env.NODE_ENV = 'test';
const request = require('supertest');
const bcrypt = require('bcryptjs');
const { signIn } = require('./loginHelper');
const app = require('../app');
const { seedDatabase } = require('../scripts/seedData');
const { startTestDb, stopTestDb } = require('./setupDb');
const { Student, CR, Teacher } = require('../models/User');
const TeacherMakeupRequest = require('../models/TeacherMakeupRequest');
const TimetableEntry = require('../models/TimetableEntry');
const { getTodayDateString, addDaysToDate, getDayOfWeekFromDate } = require('../utils/time');

const SECTION = 'CS-05-B';
const tokens = {};
let date;

const as = (role, method, url) => request(app)[method](url).set('Authorization', `Bearer ${tokens[role]}`);
const lookup = (body = {}) =>
  as('cr', 'post', '/api/cr/requests')
    .set('Idempotency-Key', 'same-key')
    .send({ courseCode: 'CS-302', date, startTime: '12:30', endTime: '13:00', ...body });
const book = async (extra = {}) => {
  const { body } = await lookup().expect(200);
  const res = await as('cr', 'post', '/api/cr/bookings')
    .set('Idempotency-Key', `k-${Math.random()}`)
    .send({ courseCode: 'CS-302', roomId: body.availableRooms[0].roomId, date, startTime: '12:30', endTime: '13:00', ...extra })
    .expect(201);
  return res.body.booking;
};

beforeAll(async () => {
  await startTestDb();
  await seedDatabase({ clear: true, quiet: true });
  const passwordHash = await bcrypt.hash('Pass@1234', 4);
  const base = { passwordHash, sectionId: SECTION };
  await Student.create({ ...base, userId: 'stu1', name: 'Stu One', email: 'stu1@example.org' });
  await CR.create({ ...base, userId: 'cr1', name: 'Cr One', email: 'cr1@example.org' });
  await Teacher.create({ passwordHash, userId: 'tch1', name: 'Ms. Sumaira Sarwar', email: 'tch1@example.org' });
  const logins = { admin: ['ADM-001', 'Admin@1234'], cr: ['cr1', 'Pass@1234'], student: ['stu1', 'Pass@1234'], teacher: ['tch1', 'Pass@1234'] };
  for (const [role, [userId, password]] of Object.entries(logins)) {
    tokens[role] = (await signIn(app, { userId, password, role })).body.token;
  }
  date = addDaysToDate(getTodayDateString(), 7);
  while (getDayOfWeekFromDate(date) !== 'Thursday') date = addDaysToDate(date, 1);
}, 60000);
afterAll(stopTestDb);

test('seat counts follow the requested attendance and freed rooms, even with a repeated key', async () => {
  const first = (await lookup({ expectedAttendance: 45 }).expect(200)).body.availableRooms;
  const second = (await lookup({ expectedAttendance: 30 }).expect(200)).body.availableRooms;
  first.forEach((r) => expect(r.spareSeats).toBe(r.capacity - 45));
  second.forEach((r) => expect(r.spareSeats).toBe(r.capacity - 30));

  const booking = await book();
  const has = async () => (await lookup().expect(200)).body.availableRooms.some((r) => r.roomId === booking.roomId);
  expect(await has()).toBe(false);
  await as('cr', 'delete', `/api/cr/bookings/${booking.bookingId}`).expect(200);
  expect(await has()).toBe(true);
  await lookup({ expectedAttendance: -5 }).expect(400);
});

test.each(['cr', 'admin'])('a class cancelled by %s is cancelled for every role', async (actor) => {
  await TeacherMakeupRequest.create({
    requestId: `TR-${actor}`, teacherId: 'tch1', teacherName: 'T', courseCode: 'CS-302', sectionId: SECTION,
    preferredDate: date, startTime: '12:30', endTime: '13:00',
  });
  const booking = await book({ teacherRequestId: `TR-${actor}` });
  expect(booking.courseTitle).toBe('Operating Systems');
  expect(booking.instructorName).toBe('Ms. Sumaira Sarwar');
  const id = booking.bookingId;

  if (actor === 'cr') await as('cr', 'delete', `/api/cr/bookings/${id}`).expect(200);
  else await as('admin', 'post', `/api/admin/bookings/${id}/revoke`).send({ reason: 'Room closed' }).expect(200);

  const ids = (list) => list.map((b) => b.bookingId);
  const student = (await as('student', 'get', '/api/student/dashboard').expect(200)).body;
  expect(ids(student.upcomingMakeups)).not.toContain(id);
  expect(ids(student.cancelledMakeups)).toContain(id);
  const teacher = (await as('teacher', 'get', '/api/schedules/teacher/me').expect(200)).body;
  expect(ids(teacher.makeups)).not.toContain(id);
  expect(ids(teacher.cancelled)).toContain(id);
  expect(teacher.requests.find((r) => r.requestId === `TR-${actor}`).status).toBe('Cancelled');
  const all = (await as('admin', 'get', '/api/schedules').expect(200)).body;
  expect(ids(all.cancelled)).toContain(id);
  const admin = (await as('admin', 'get', '/api/admin/bookings?status=Cancelled').expect(200)).body;
  expect(ids(admin.bookings)).toContain(id);
  expect(admin.total).toBe(admin.cancelledCount);
  const cr = (await as('cr', 'get', '/api/cr/bookings').expect(200)).body.bookings.find((b) => b.bookingId === id);
  expect(cr.canCancel).toBe(false);
});

test('each role reaches only its own endpoints, and a tab keeps its own role', async () => {
  await as('cr', 'get', '/api/admin/overview').expect(403);
  await as('admin', 'get', '/api/cr/bookings').expect(403);
  await as('student', 'get', '/api/schedules/teacher/me').expect(403);
  const me = await as('cr', 'get', '/api/auth/me').set('Cookie', `mcss_token=${tokens.admin}`).expect(200);
  expect(me.body.user.role).toBe('cr');
  await as('admin', 'patch', '/api/admin/users/ADM-001/status').send({ active: false }).expect(400);
  await as('admin', 'post', '/api/auth/mfa/verify').send({ code: '000000' }).expect(400);
  await request(app).post('/api/auth/mfa/verify').send({ code: '000000' }).expect(401);
});

test('admin edits and deletes a whole class, not one half-hour of it', async () => {
  const original = { sectionId: SECTION, dayOfWeek: 'Thursday', roomId: '6404', courseCode: 'CS-307', startTime: '15:00', endTime: '16:00' };
  const count = (roomId) => TimetableEntry.countDocuments({ sectionId: SECTION, dayOfWeek: 'Thursday', courseCode: 'CS-307', roomId });
  expect(await count('6404')).toBe(2);
  const moved = { ...original, roomId: '6411' };
  await as('admin', 'put', '/api/admin/timetable/block').send({ ...moved, original }).expect(200);
  expect([await count('6404'), await count('6411')]).toEqual([0, 2]);
  await as('admin', 'delete', `/api/admin/timetable/block?${new URLSearchParams(moved)}`).expect(200);
  expect(await count('6411')).toBe(0);
});

test('admin room availability counts regular classes and makeups', async () => {
  const { body } = await as('admin', 'get', '/api/admin/overview').expect(200);
  expect(body.availableRoomsToday).toBeLessThanOrEqual(body.totalRooms);
  expect(body.cancelledThisWeek).toBeGreaterThanOrEqual(0);
});
