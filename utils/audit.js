const AuditLog = require('../models/AuditLog');

async function writeAuditLog(
  {
    actorId = 'SYSTEM',
    role = 'system',
    action,
    entityType,
    entityId = null,
    before = null,
    after = null,
    ip = null,
    success = true,
    details = null,
  },
  session = null
) {
  try {
    const entry = {
      actorId,
      role,
      action,
      entityType,
      entityId,
      before,
      after,
      ip,
      timestamp: new Date(),
      success,
      details,
    };
    if (session) {
      await AuditLog.create([entry], { session });
    } else {
      await AuditLog.create(entry);
    }
  } catch (err) {
    console.error('[AuditLog] Failed to write audit log:', err.message);
  }
}

module.exports = { writeAuditLog };
