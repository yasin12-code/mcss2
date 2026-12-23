const mongoose = require('mongoose');

const crMappingSchema = new mongoose.Schema(
  {
    crId: { type: String, required: true, unique: true, trim: true, index: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    sectionId: { type: String, required: true, trim: true, index: true },
    courses: { type: [String], default: [] },
    active: { type: Boolean, default: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model('CRMapping', crMappingSchema);
