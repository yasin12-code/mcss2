const mongoose = require('mongoose');

const failedNotificationSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, trim: true, index: true },
    email: { type: String, trim: true, default: null },
    bookingId: { type: String, trim: true, default: null, index: true },
    channel: { type: String, enum: ['email', 'in_app'], default: 'email' },
    type: { type: String, enum: ['confirmed', 'revoked', 'timetable_changed'], default: 'confirmed' },
    subject: { type: String, trim: true, default: '' },
    message: { type: String, required: true },
    error: { type: String, required: true },
    retryCount: { type: Number, default: 0 },
    status: { type: String, enum: ['pending', 'resolved'], default: 'pending', index: true },
    resolvedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model('FailedNotification', failedNotificationSchema);
