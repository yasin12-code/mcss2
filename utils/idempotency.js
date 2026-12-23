const IdempotencyRecord = require('../models/IdempotencyRecord');

async function findIdempotencyRecord(key, actorId, endpoint) {
  if (!key) return null;
  return IdempotencyRecord.findOne({ key, actorId, endpoint }).lean();
}

async function saveIdempotencyRecord({ key, actorId, endpoint, statusCode, responseBody, ttlHours = 24 }, session = null) {
  if (!key) return null;
  const expiresAt = new Date(Date.now() + ttlHours * 60 * 60 * 1000);
  const doc = {
    key,
    actorId,
    endpoint,
    statusCode,
    responseBody,
    expiresAt,
  };
  if (session) {
    return IdempotencyRecord.create([doc], { session });
  }
  return IdempotencyRecord.findOneAndUpdate(
    { key },
    { $setOnInsert: doc },
    { upsert: true, new: true }
  );
}

module.exports = { findIdempotencyRecord, saveIdempotencyRecord };
