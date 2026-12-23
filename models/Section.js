const mongoose = require('mongoose');

const sectionSchema = new mongoose.Schema(
  {
    sectionId: { type: String, required: true, unique: true, trim: true, index: true },
    name: { type: String, required: true, trim: true },
    batch: { type: String, required: true, trim: true },
    program: { type: String, trim: true, default: 'BS Computer Science' },
    semester: { type: Number, default: 5 },
    studentCount: { type: Number, default: 0 },
    courses: { type: [String], default: [] },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Section', sectionSchema);
