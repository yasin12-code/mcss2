const mongoose = require('mongoose');

const notificationSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, trim: true, index: true },
    bookingId: { type: String, trim: true, default: null, index: true },
    type: {
      type: String,
      enum: ['confirmed', 'revoked', 'timetable_changed', 'signup_pending', 'booking_pending', 'teacher_request', 'approved', 'rejected'],
      required: true,
    },
    title: { type: String, trim: true, default: 'Schedule Update' },
    message: { type: String, required: true, trim: true },
    read: { type: Boolean, default: false, index: true },
  },
  { timestamps: true }
);

notificationSchema.index({ userId: 1, createdAt: -1 });

module.exports = mongoose.model('Notification', notificationSchema);
