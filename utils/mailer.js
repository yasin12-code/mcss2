const nodemailer = require('nodemailer');
const EmailLog = require('../models/EmailLog');

let transporter = null;

function isSmtpConfigured() {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
}

function getTransporter() {
  if (!isSmtpConfigured()) return null;
  if (transporter) return transporter;

  transporter = nodemailer.createTransport({
    pool: true,
    maxConnections: 5,
    maxMessages: 100,
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT) || 587,
    secure: process.env.SMTP_SECURE === 'true',
    auth: {
      user: String(process.env.SMTP_USER).trim(),
      pass: String(process.env.SMTP_PASS).replace(/\s+/g, ''),
    },
  });
  return transporter;
}

async function sendEmail({ to, subject, text, html, category = 'notification' }) {
  const started = Date.now();
  if (!isSmtpConfigured()) {
    console.info(`[Mailer] SMTP not configured; skipping email to ${to} (${subject})`);
    try {
      await EmailLog.create({
        to,
        subject,
        text: category === 'login-code' ? '[redacted]' : text || '',
        category,
        status: 'simulated',
        latencyMs: Date.now() - started,
      });
    } catch {
      // ignore logging error if DB unavailable
    }
    return { skipped: true, sent: false };
  }
  try {
    const client = getTransporter();
    await client.sendMail({
      from: process.env.SMTP_FROM || `"MCSS Notifications" <${process.env.SMTP_USER}>`,
      to,
      subject,
      text,
      html,
    });
    try {
      await EmailLog.create({
        to,
        subject,
        text: category === 'login-code' ? '[redacted]' : text || '',
        category,
        status: 'sent',
        latencyMs: Date.now() - started,
      });
    } catch {
      // ignore
    }
    return { sent: true, skipped: false };
  } catch (err) {
    console.error(`[Mailer] Failed sending email to ${to}:`, err.message);
    try {
      await EmailLog.create({
        to,
        subject,
        text: category === 'login-code' ? '[redacted]' : text || '',
        category,
        status: 'failed',
        latencyMs: Date.now() - started,
        error: err.message,
      });
    } catch {
      // ignore
    }
    return { sent: false, skipped: false, error: err.message };
  }
}

/**
 * Non-blocking fast email dispatch for instant API responses.
 */
function sendFastEmail({ to, subject, text, html, category = 'auto' }) {
  if (!to || !subject) return { queued: false };
  setImmediate(() => {
    sendEmail({ to, subject, text, html, category }).catch(() => {});
  });
  return { queued: true, to, subject };
}

module.exports = { isSmtpConfigured, sendEmail, sendFastEmail };
