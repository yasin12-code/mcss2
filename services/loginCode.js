const crypto = require('crypto');
const mongoose = require('mongoose');
const { sendEmail } = require('../utils/mailer');

// One outstanding challenge per account, shared across server instances.
const LoginCode = mongoose.model('LoginCode', new mongoose.Schema({
  _id: mongoose.Schema.Types.ObjectId,
  challengeId: { type: String, index: true },
  email: String,
  tokenVersion: Number,
  expiresAt: { type: Date, expires: 0 },
  digest: String,
  attempts: Number,
}));

function digest(challengeId, code) {
  return crypto.createHmac('sha256', process.env.JWT_SECRET)
    .update('login:' + challengeId + ':' + code).digest('hex');
}

async function issueLoginCode(user) {
  const failed = { ok: false, status: 503, error: 'Could not send a login code. Please try again or contact the administrator.' };
  if (!process.env.JWT_SECRET || !/^[^\s,;<>@]+@[^\s,;<>@]+$/.test(user.email)) return failed;
  const challengeId = crypto.randomBytes(24).toString('hex');
  const code = String(crypto.randomInt(1000000)).padStart(6, '0');
  const expiresAt = new Date(Date.now() + 120000);
  await LoginCode.updateOne({ _id: user._id }, { $set: {
    challengeId, email: user.email, tokenVersion: user.tokenVersion,
    expiresAt, digest: digest(challengeId, code), attempts: 5,
  } }, { upsert: true });

  const result = await sendEmail({
    to: user.email, category: 'login-code', subject: 'Your MCSS sign-in code',
    text: 'Your MCSS sign-in code is ' + code + '. It expires in two minutes. Never share this code. If you did not sign in, change your password.',
  });
  if (!result.sent || expiresAt <= new Date()) {
    await LoginCode.deleteOne({ challengeId });
    return failed;
  }
  return { ok: true, otpRequired: true, challengeId, expiresAt,
    remainingMs: expiresAt.getTime() - Date.now(), destination: user.email.replace(/^(.).*@/, '$1***@') };
}

async function consumeLoginCode(challengeId, code) {
  if (typeof challengeId !== 'string' || !/^[a-f0-9]{48}$/.test(challengeId) ||
      typeof code !== 'string' || !/^\d{6}$/.test(code)) return null;
  const filter = { challengeId, expiresAt: { $gt: new Date() }, attempts: { $gt: 0 } };
  const match = await LoginCode.findOneAndDelete({ ...filter, digest: digest(challengeId, code) });
  if (!match) await LoginCode.updateOne(filter, { $inc: { attempts: -1 } });
  return match;
}

module.exports = { issueLoginCode, consumeLoginCode };
