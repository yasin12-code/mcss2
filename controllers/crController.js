const crService = require('../services/crService');
const { writeAuditLog } = require('../utils/audit');

async function lookupAvailability(req, res) {
  try {
    const idempotencyKey = req.get('Idempotency-Key') || req.body?.idempotencyKey;
    const result = await crService.requestMakeup(req.user, {
      ...req.body,
      idempotencyKey,
    });
    if (!result.ok) {
      return res.status(result.status).json({ error: result.error });
    }
    return res.status(result.status).json(result.data);
  } catch (err) {
    console.error('[CR Lookup] Error:', err.message);
    await writeAuditLog({
      actorId: req.user?.userId || 'CR',
      role: req.user?.role || 'cr',
      action: 'AVAILABILITY_LOOKUP_ERROR',
      entityType: 'TimetableEntry',
      ip: req.ip,
      success: false,
      details: { error: err.message },
    });
    return res.status(503).json({
      error: 'Unable to check timetable availability right now. You can retry or save as draft.',
      allowDraft: true,
    });
  }
}

async function createBooking(req, res) {
  const idempotencyKey = req.get('Idempotency-Key') || req.body?.idempotencyKey;
  const result = await crService.bookMakeup(req.user, req.body, {
    idempotencyKey,
    ip: req.ip,
  });
  if (!result.ok) {
    return res.status(result.status).json({ error: result.error });
  }
  return res.status(result.status).json(result.data);
}

async function cancelBooking(req, res, next) {
  try {
    const result = await crService.cancelOwnBooking(req.user, req.params.id, { ip: req.ip });
    if (!result.ok) {
      return res.status(result.status).json({ error: result.error });
    }
    return res.status(result.status).json(result.data);
  } catch (err) {
    return next(err);
  }
}

async function listMyBookings(req, res, next) {
  try {
    const data = await crService.getCrBookings(req.user);
    return res.status(200).json(data);
  } catch (err) {
    return next(err);
  }
}

async function saveDraft(req, res, next) {
  try {
    const draft = await crService.saveDraft(req.user, req.body);
    return res.status(201).json({ draft });
  } catch (err) {
    return next(err);
  }
}

async function getDrafts(req, res, next) {
  try {
    const drafts = await crService.getDrafts(req.user);
    return res.status(200).json({ drafts });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  lookupAvailability,
  createBooking,
  cancelBooking,
  listMyBookings,
  saveDraft,
  getDrafts,
};
