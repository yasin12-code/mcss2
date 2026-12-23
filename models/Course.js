const mongoose = require('mongoose');

const courseSchema = new mongoose.Schema(
  {
    courseCode: { type: String, required: true, unique: true, trim: true, uppercase: true, index: true },
    title: { type: String, required: true, trim: true },
    instructorName: { type: String, required: true, trim: true },
    instructorEmail: { type: String, required: true, trim: true, lowercase: true },
    creditHours: { type: Number, default: 3 },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Course', courseSchema);
