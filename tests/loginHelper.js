const request = require('supertest');
process.env.JWT_SECRET = 'test-only-secret';
process.env.SMTP_HOST = 'mail.invalid';
process.env.SMTP_USER = 'test@example.org';
process.env.SMTP_PASS = 'dummy';
const outbox = jest.fn().mockResolvedValue({});
jest.spyOn(require('nodemailer'), 'createTransport').mockReturnValue({ sendMail: outbox });

async function begin(app, credentials) {
  const res = await request(app).post('/api/auth/login').send(credentials).expect(200);
  expect(res.body.otpRequired).toBe(true);
  expect(res.body.token).toBeUndefined();
  expect(res.headers['set-cookie']).toBeUndefined();
  const mail = outbox.mock.calls.map(([msg]) => msg).reverse().find(msg => msg.subject === 'Your MCSS sign-in code');
  return { challengeId: res.body.challengeId, code: mail.text.match(/\d{6}/)[0] };
}

async function signIn(app, credentials) {
  const challenge = await begin(app, credentials);
  return request(app).post('/api/auth/verify-email').send(challenge).expect(200);
}
module.exports = { signIn, begin, outbox };
