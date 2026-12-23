const mongoose = require('mongoose');

const roomReservationSchema = new mongoose.Schema(
  {
    roomId: { type: String, required: true, trim: true },
    date: { type: String, required: true, trim: true }, // YYYY-MM-DD
    slotId: { type: String, required: true, trim: true },
    bookingId: { type: String, required: true, trim: true, index: true },
    sectionId: { type: String, required: true, trim: true },
  },
  { timestamps: true }
);

// Critical unique compound index preventing double booking
roomReservationSchema.index({ roomId: 1, date: 1, slotId: 1 }, { unique: true });

module.exports = mongoose.model('RoomReservation', roomReservationSchema);
