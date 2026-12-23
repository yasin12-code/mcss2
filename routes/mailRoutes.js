const express = require('express');
const { authenticate } = require('../middleware/auth');
const { requireRole } = require('../middleware/rbac');
const { ROLES } = require('../config/constants');
const { sendFastEmail, isSmtpConfigured } = require('../utils/mailer');
const EmailLog = require('../models/EmailLog');

const router = express.Router();
router.use(authenticate, requireRole(ROLES.ADMIN));

router.post('/send', (req, res) => {
  const { to, subject, text, html, category } = req.body || {};
  if (!to || !subject) {
    return res.status(400).json({ error: 'Recipient (to) and subject are required' });
  }
  const queued = sendFastEmail({ to, subject, text, html, category: category || 'api' });
  return res.status(202).json({
    queued: true,
    smtpConfigured: isSmtpConfigured(),
    ...queued,
  });
});

router.get('/logs', async (_req, res, next) => {
  try {
    const logs = await EmailLog.find({}).sort({ createdAt: -1 }).limit(100).lean();
    return res.status(200).json({ logs, smtpConfigured: isSmtpConfigured() });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
