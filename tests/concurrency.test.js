const { signIn } = require('./loginHelper');
const request = require('supertest');
const app = require('../app');
const { startTestDb, stopTestDb } = require('./setupDb');
const { seedDatabase } = require('../scripts/seedData');
const { addDaysToDate, getTodayDateString } = require('../utils/time');

describe('Concurrency Test: Parallel Booking Race Condition', () => {
  let crToken;

  beforeAll(async () => {
    await startTestDb();
    await seedDatabase({ clear: true, quiet: true });

    // Sign up CR for Excel section SE-02
    await request(app).post('/api/auth/register').send({
      userId: 'CR-SE02-RACE',
      username: 'CR-SE02-RACE',
      name: 'Race Test CR',
      email: 'race.cr@mcss.edu.pk',
      password: 'Cr@123456',
      role: 'cr',
      sectionId: 'SE-02',
    });

    // Admin approves CR signup
    const adminLogin = await signIn(app, { userId: 'ADM-001', password: 'Admin@1234', role: 'admin' });
    await request(app)
      .post('/api/admin/signups/CR-SE02-RACE/approve')
      .set('Authorization', `Bearer ${adminLogin.body.token}`);

    const loginRes = await signIn(app, { userId: 'CR-SE02-RACE', password: 'Cr@123456', role: 'cr' });
    crToken = loginRes.body.token;
  });

  afterAll(async () => {
    await stopTestDb();
  });

  test('N parallel bookings for the same room/date/slot -> exactly 1 succeeds', async () => {
    const targetDate = addDaysToDate(getTodayDateString(), 15);
    const N = 8;

    const requests = Array.from({ length: N }, (_, idx) =>
      request(app)
        .post('/api/cr/bookings')
        .set('Authorization', `Bearer ${crToken}`)
        .set('Idempotency-Key', `race-key-${idx}-${Date.now()}`)
        .send({
          courseCode: 'CS-102',
          sectionId: 'SE-02',
          roomId: '6411',
          date: targetDate,
          startTime: '14:00',
          endTime: '15:00',
          expectedAttendance: 45,
        })
    );

    const results = await Promise.all(requests);
    const successes = results.filter((r) => r.status === 201);
    const conflicts = results.filter((r) => r.status === 409);

    expect(successes.length).toBe(1);
    expect(conflicts.length).toBe(N - 1);
    conflicts.forEach((c) => {
      expect(c.body.error).toBe('Slot unavailable. Please select another option.');
    });
  });
});
