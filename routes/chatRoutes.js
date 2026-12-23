const express = require('express');
const { authenticate } = require('../middleware/auth');
const { askGemini } = require('../services/chatService');

const router = express.Router();
router.use(authenticate);

router.get('/status', (_req, res) => {
  res.status(200).json({
    configured: Boolean((process.env.GEMINI_API_KEY || '').trim()),
    model: (process.env.GEMINI_MODEL || 'gemini-2.5-flash').trim(),
  });
});

router.post('/', async (req, res, next) => {
  try {
    const { message, history } = req.body || {};
    const result = await askGemini({ user: req.user, message, history });
    if (!result.ok) {
      return res.status(result.status).json({ error: result.error });
    }
    return res.status(200).json(result.data);
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
