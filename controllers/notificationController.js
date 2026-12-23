const notificationService = require('../services/notificationService');

async function list(req, res, next) {
  try {
    const data = await notificationService.getUserNotifications(req.user.userId);
    return res.status(200).json(data);
  } catch (err) {
    return next(err);
  }
}

async function markRead(req, res, next) {
  try {
    const updated = await notificationService.markNotificationRead(req.user.userId, req.params.id);
    if (!updated) {
      return res.status(404).json({ error: 'Notification not found' });
    }
    return res.status(200).json({ notification: updated });
  } catch (err) {
    return next(err);
  }
}

module.exports = { list, markRead };
