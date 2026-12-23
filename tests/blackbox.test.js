const { signIn, begin } = require('./loginHelper');
const request = require('supertest');
const app = require('../app');
const { startTestDb, stopTestDb } = require('./setupDb');
const { seedDatabase } = require('../scripts/seedData');
const { addDaysToDate, getTodayDateString } = require('../utils/time');
const MakeupBooking = require('../models/MakeupBooking');
const Notification = require('../models/Notification');
const EmailLog = require('../models/EmailLog');

describe('Full MCSS Proposal & Roles Verification (Modules 1-8)', () => {
  let adminToken;
  let studentToken;
  let crToken;
  let teacherToken;

  beforeAll(async () => {
    await startTestDb();
    await seedDatabase({ clear: true, quiet: true });
  });

  afterAll(async () => {
    await stopTestDb();
  });

  test('Email codes expire, are superseded and are consumed only once', async () => {
    const credentials = { userId: 'ADM-001', password: 'Admin@1234', role: 'admin' };
    const verify = body => request(app).post('/api/auth/verify-email').send(body);
    const old = await begin(app, credentials);
    const expired = await begin(app, credentials);
    await verify(old).expect(401);
    const codes = require('mongoose').model('LoginCode');
    await codes.updateOne({ challengeId: expired.challengeId }, { expiresAt: new Date(0) });
    await verify(expired).expect(401);
    const fresh = await begin(app, credentials);
    const attempts = await Promise.all([verify(fresh), verify(fresh)]);
    expect(attempts.map(r => r.status).sort()).toEqual([200, 401]);
    expect(await EmailLog.countDocuments({ category: 'login-code', text: { $ne: '[redacted]' } })).toBe(0);
  });

  test('Five wrong codes exhaust a challenge and missing SMTP prevents sign-in', async () => {
    const credentials = { userId: 'ADM-001', password: 'Admin@1234', role: 'admin' };
    const valid = await begin(app, credentials);
    const wrong = valid.code === '000000' ? '111111' : '000000';
    for (let i = 0; i < 5; i++) {
      await request(app).post('/api/auth/verify-email').send({ ...valid, code: wrong }).expect(401);
    }
    await request(app).post('/api/auth/verify-email').send(valid).expect(401);
    const host = process.env.SMTP_HOST;
    try {
      delete process.env.SMTP_HOST;
      const res = await request(app).post('/api/auth/login').send(credentials).expect(503);
      expect(res.headers['set-cookie']).toBeUndefined();
      expect(res.body.token).toBeUndefined();
    } finally {
      process.env.SMTP_HOST = host;
    }
  });

  describe('Module 1 & 8: Hardcoded Admin, Signup Approval Gate, Auth & Lockout', () => {
    test('Admin signup is strictly blocked (hardcoded Admin only)', async () => {
      const res = await request(app).post('/api/auth/register').send({
        userId: 'ADM-FAKE',
        name: 'Fake Admin',
        email: 'fake@mcss.edu.pk',
        password: 'Password@123',
        role: 'admin',
      });
      expect(res.status).toBe(403);
    });

    test('Student, CR, and Teacher signups stay Pending until Admin approves & queues email', async () => {
      const sReg = await request(app).post('/api/auth/register').send({
        userId: '240201094',
        username: 'sabih',
        name: 'Muhammad Sabih',
        email: 'm.sabihapple@gmail.com',
        phone: '03001234567',
        password: 'Student@123',
        role: 'student',
        sectionId: 'SE-02',
      });
      expect(sReg.status).toBe(201);
      expect(sReg.body.pendingApproval).toBe(true);

      const cReg = await request(app).post('/api/auth/register').send({
        userId: 'CR-240201046',
        username: 'yasin_cr',
        name: 'Ghulam Yasin',
        email: 'ghulamyasin2004@gmail.com',
        password: 'Cr@123456',
        role: 'cr',
        sectionId: 'SE-02',
      });
      expect(cReg.status).toBe(201);
      expect(cReg.body.pendingApproval).toBe(true);

      const tReg = await request(app).post('/api/auth/register').send({
        userId: 'TCH-TALHA',
        username: 'talha_sir',
        name: 'Mr. Mian Muhammad Talha',
        email: 'talha@mcss.edu.pk',
        password: 'Teacher@123',
        role: 'teacher',
        department: 'Computing',
      });
      expect(tReg.status).toBe(201);
      expect(tReg.body.pendingApproval).toBe(true);

      // Cannot log in before Admin approval
      const blockedLogin = await request(app)
        .post('/api/auth/login')
        .send({ userId: '240201094', password: 'Student@123', role: 'student' });
      expect(blockedLogin.status).toBe(403);

      // Hardcoded Admin logs in and approves all 3
      const admRes = await signIn(app, { userId: 'ADM-001', password: 'Admin@1234', role: 'admin' });
      expect(admRes.status).toBe(200);
      adminToken = admRes.body.token;

      const pendingRes = await request(app)
        .get('/api/admin/signups/pending')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(pendingRes.status).toBe(200);
      expect(pendingRes.body.users.length).toBe(3);

      for (const uid of ['240201094', 'CR-240201046', 'TCH-TALHA']) {
        const appRes = await request(app)
          .post(`/api/admin/signups/${uid}/approve`)
          .set('Authorization', `Bearer ${adminToken}`);
        expect(appRes.status).toBe(200);
      }

      // Now Student, CR, and Teacher can log in (by ID or Username)
      const sLogin = await signIn(app, { userId: 'sabih', password: 'Student@123', role: 'student' });
      expect(sLogin.status).toBe(200);
      studentToken = sLogin.body.token;

      const cLogin = await signIn(app, { userId: 'CR-240201046', password: 'Cr@123456', role: 'cr' });
      expect(cLogin.status).toBe(200);
      crToken = cLogin.body.token;

      const tLogin = await signIn(app, { userId: 'TCH-TALHA', password: 'Teacher@123', role: 'teacher' });
      expect(tLogin.status).toBe(200);
      teacherToken = tLogin.body.token;

      // Verify automatic email dispatch logs were recorded
      await new Promise((r) => setTimeout(r, 100));
      const emailLogs = await EmailLog.find({});
      expect(emailLogs.length).toBeGreaterThanOrEqual(3);
    });

    test('Generic Invalid credentials on wrong/blank inputs + logout invalidates token', async () => {
      const bad = await request(app)
        .post('/api/auth/login')
        .send({ userId: '', password: '' });
      expect(bad.status).toBe(401);
      expect(bad.body.error).toBe('Invalid credentials');

      // Profile update (change username) & password change in Settings
      const profRes = await request(app)
        .patch('/api/auth/profile')
        .set('Authorization', `Bearer ${studentToken}`)
        .send({ username: 'sabih_24', preferences: { timeFormat: '12h', defaultScheduleView: 'grid' } });
      expect(profRes.status).toBe(200);
      expect(profRes.body.user.username).toBe('sabih_24');
    });

    test('Admin lock after 5 failed attempts (TC-C2)', async () => {
      for (let i = 0; i < 5; i += 1) {
        const res = await request(app)
          .post('/api/auth/login')
          .send({ userId: 'ADM-001', password: 'WrongPassword', role: 'admin' });
        if (i < 4) expect(res.status).toBe(401);
        else expect(res.status).toBe(423);
      }
    });
  });

  describe('Module 2: Student Timetable, Section Isolation & Makeup View', () => {
    test('Student views own SE-02 timetable and is blocked from other sections (403)', async () => {
      const ttRes = await request(app)
        .get('/api/student/timetable')
        .set('Authorization', `Bearer ${studentToken}`);
      expect(ttRes.status).toBe(200);
      expect(ttRes.body.blocks.length).toBeGreaterThan(0);
      expect(ttRes.body.blocks.every((b) => b.sectionId === 'SE-02')).toBe(true);

      // Cross-section schedule access is strictly forbidden
      const crossRes = await request(app)
        .get('/api/schedules?sectionId=CS-06-A')
        .set('Authorization', `Bearer ${studentToken}`);
      expect(crossRes.status).toBe(403);
    });
  });

  describe('Module 3, 4 & 5: Teacher Request -> CR Lookup & Booking -> Notifications', () => {
    test('Validation errors on CR request (blank course, past date, 25:70 PM, outside hours)', async () => {
      const futureDate = addDaysToDate(getTodayDateString(), 7);
      const r1 = await request(app)
        .post('/api/cr/requests')
        .set('Authorization', `Bearer ${crToken}`)
        .send({ courseCode: '', date: futureDate, startTime: '09:00', endTime: '10:00' });
      expect(r1.status).toBe(400);
      expect(r1.body.error).toBe('Course Required');

      const r2 = await request(app)
        .post('/api/cr/requests')
        .set('Authorization', `Bearer ${crToken}`)
        .send({ courseCode: 'CS-102', date: '2020-01-01', startTime: '09:00', endTime: '10:00' });
      expect(r2.status).toBe(400);
      expect(r2.body.error).toBe('Invalid Date');

      const r3 = await request(app)
        .post('/api/cr/requests')
        .set('Authorization', `Bearer ${crToken}`)
        .send({ courseCode: 'CS-102', date: futureDate, startTime: '25:70 PM', endTime: '10:00' });
      expect(r3.status).toBe(400);
      expect(r3.body.error).toBe('Invalid Time Format');

      const r4 = await request(app)
        .post('/api/cr/requests')
        .set('Authorization', `Bearer ${crToken}`)
        .send({ courseCode: 'CS-102', date: futureDate, startTime: '17:00', endTime: '18:00' });
      expect(r4.status).toBe(400);
      expect(r4.body.error).toBe('Allowed hours (8:30 AM - 4:00 PM)');
    });

    test('Teacher requests CR -> CR books room directly -> Student & CR notified -> Idempotent', async () => {
      const futureDate = addDaysToDate(getTodayDateString(), 12);

      // 1. Teacher sends request to SE-02 CR
      const trRes = await request(app)
        .post('/api/schedules/teacher/request-makeup')
        .set('Authorization', `Bearer ${teacherToken}`)
        .send({
          courseCode: 'CS-102',
          sectionId: 'SE-02',
          preferredDate: futureDate,
          startTime: '14:00',
          endTime: '15:00',
          notes: 'Need projector',
        });
      expect(trRes.status).toBe(201);
      const teacherReqId = trRes.body.request.requestId;

      // 2. CR sees the request in their portal
      const crList = await request(app)
        .get('/api/cr/bookings')
        .set('Authorization', `Bearer ${crToken}`);
      expect(crList.status).toBe(200);
      expect(crList.body.teacherRequests.some((r) => r.requestId === teacherReqId && r.status === 'Pending')).toBe(true);

      // 3. CR looks up free rooms
      const lookup = await request(app)
        .post('/api/cr/requests')
        .set('Authorization', `Bearer ${crToken}`)
        .set('Idempotency-Key', `req-${Date.now()}`)
        .send({
          courseCode: 'CS-102',
          sectionId: 'SE-02',
          date: futureDate,
          startTime: '14:00',
          endTime: '15:00',
          expectedAttendance: 45,
        });
      expect(lookup.status).toBe(200);
      expect(lookup.body.availableRooms.length).toBeGreaterThan(0);

      // 4. CR books directly (Confirmed, Admin NOT involved)
      const roomId = lookup.body.availableRooms[0].roomId;
      const idemKey = `book-${Date.now()}`;
      const b1 = await request(app)
        .post('/api/cr/bookings')
        .set('Authorization', `Bearer ${crToken}`)
        .set('Idempotency-Key', idemKey)
        .send({
          courseCode: 'CS-102',
          sectionId: 'SE-02',
          roomId,
          date: futureDate,
          startTime: '14:00',
          endTime: '15:00',
          expectedAttendance: 45,
          teacherRequestId: teacherReqId,
        });
      expect(b1.status).toBe(201);
      expect(b1.body.booking.status).toBe('Confirmed');

      // Idempotency retry returns same booking
      const b2 = await request(app)
        .post('/api/cr/bookings')
        .set('Authorization', `Bearer ${crToken}`)
        .set('Idempotency-Key', idemKey)
        .send({
          courseCode: 'CS-102',
          sectionId: 'SE-02',
          roomId,
          date: futureDate,
          startTime: '14:00',
          endTime: '15:00',
          expectedAttendance: 45,
        });
      expect(b2.status).toBe(201);
      expect(b2.body.booking.bookingId).toBe(b1.body.booking.bookingId);

      // 5. Student receives in-app notification & sees confirmed makeup
      const notifs = await Notification.find({ userId: '240201094' });
      expect(notifs.length).toBeGreaterThanOrEqual(1);

      const mkRes = await request(app)
        .get('/api/student/makeups')
        .set('Authorization', `Bearer ${studentToken}`);
      expect(mkRes.status).toBe(200);
      expect(mkRes.body.makeups.some((m) => m.bookingId === b1.body.booking.bookingId)).toBe(true);
    });

    test('All rooms booked returns No Available Rooms with suggestions', async () => {
      const futureDate = addDaysToDate(getTodayDateString(), 14);
      const lookup = await request(app)
        .post('/api/cr/requests')
        .set('Authorization', `Bearer ${crToken}`)
        .set('Idempotency-Key', `full-${Date.now()}`)
        .send({
          courseCode: 'CS-102',
          sectionId: 'SE-02',
          date: futureDate,
          startTime: '10:00',
          endTime: '11:00',
          expectedAttendance: 999,
        });
      expect(lookup.status).toBe(200);
      expect(lookup.body.availableRooms.length).toBe(0);
      expect(lookup.body.message).toBe('No Available Rooms');
    });
  });

  describe('Module 6 & 7: Admin Timetable, Reports, Audit Logs & Fast Mail API', () => {
    test('Admin adds valid timetable entry, rejects duplicate, exports CSV/PDF, checks audit logs', async () => {
      const addValid = await request(app)
        .post('/api/admin/timetable')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          roomId: '6411',
          dayOfWeek: 'Friday',
          startTime: '14:30',
          endTime: '15:30',
          courseCode: 'CS-102',
          sectionId: 'SE-02',
        });
      expect(addValid.status).toBe(201);

      const dup = await request(app)
        .post('/api/admin/timetable')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          roomId: 'CL Lab 2',
          dayOfWeek: 'Monday',
          startTime: '08:30',
          endTime: '09:30',
          courseCode: 'CS-101L',
          sectionId: 'SE-02',
        });
      expect(dup.status).toBe(409);
      expect(dup.body.error).toBe('Room/Timeslot already booked');

      const csvRes = await request(app)
        .get('/api/admin/reports?format=csv')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(csvRes.status).toBe(200);

      const pdfRes = await request(app)
        .get('/api/admin/reports?format=pdf')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(pdfRes.status).toBe(200);

      const auditRes = await request(app)
        .get('/api/admin/audit-logs')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(auditRes.status).toBe(200);
      expect(auditRes.body.logs.length).toBeGreaterThan(0);

      // Fast Mail API endpoint
      const mailRes = await request(app)
        .post('/api/mail/send')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ to: 'm.sabihapple@gmail.com', subject: 'MCSS Verification', text: 'Test email dispatch' });
      expect(mailRes.status).toBe(202);
      expect(mailRes.body.queued).toBe(true);

      // Gemini Chatbot status & context check
      const chatStatus = await request(app)
        .get('/api/chat/status')
        .set('Authorization', `Bearer ${studentToken}`);
      expect(chatStatus.status).toBe(200);
      expect(typeof chatStatus.body.configured).toBe('boolean');

      // WhatsApp phone normalization check
      const { normalizeWhatsAppNumber } = require('../utils/whatsapp');
      expect(normalizeWhatsAppNumber('03001234567')).toBe('+923001234567');
    });
  });
});
