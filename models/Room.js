const mongoose = require('mongoose');

const roomSchema = new mongoose.Schema(
  {
    roomId: { type: String, required: true, unique: true, trim: true, index: true },
    name: { type: String, required: true, trim: true },
    capacity: { type: Number, required: true, min: 1 },
    building: { type: String, required: true, trim: true },
    features: { type: [String], default: [] },
    active: { type: Boolean, default: true },
  },
  { timestamps: true }
);

roomSchema.index({ capacity: 1, active: 1 });

module.exports = mongoose.model('Room', roomSchema);
