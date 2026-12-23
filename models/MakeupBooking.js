const mongoose = require('mongoose');
const { BOOKING_STATUS } = require('../config/constants');

const makeupBookingSchema = new mongoose.Schema(
  {
    bookingId: { type: String, required: true, unique: true, trim: true, index: true },
    courseCode: { type: String, required: true, trim: true, uppercase: true, index: true },
    sectionId: { type: String, required: true, trim: true, index: true },
    roomId: { type: String, required: true, trim: true, index: true },
    date: { type: String, required: true, trim: true, index: true }, // YYYY-MM-DD
    slotIds: { type: [String], required: true },
    startTime: { type: String, required: true, trim: true },
    endTime: { type: String, required: true, trim: true },
    crId: { type: String, required: true, trim: true, index: true },
    crName: { type: String, trim: true },
    expectedAttendance: { type: Number, required: true, min: 1 },
    notes: { type: String, trim: true, default: '' },
    status: {
      type: String,
      enum: Object.values(BOOKING_STATUS),
      default: BOOKING_STATUS.CONFIRMED,
      index: true,
    },
    idempotencyKey: { type: String, required: true, unique: true, trim: true, index: true },
    flagged: { type: Boolean, default: false },
    flagReason: { type: String, trim: true, default: null },
    notifiedCount: { type: Number, default: 0 },
    totalRecipients: { type: Number, default: 0 },
    revokedBy: { type: String, default: null },
    revokedAt: { type: Date, default: null },
    reason: { type: String, default: null },
  },
  { timestamps: true }
);

makeupBookingSchema.index({ sectionId: 1, date: 1, status: 1 });

module.exports = mongoose.model('MakeupBooking', makeupBookingSchema);
