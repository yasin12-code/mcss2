const mongoose = require('mongoose');

const teacherMakeupRequestSchema = new mongoose.Schema(
  {
    requestId: { type: String, required: true, unique: true, trim: true, index: true },
    teacherId: { type: String, required: true, trim: true, index: true },
    teacherName: { type: String, required: true, trim: true },
    teacherEmail: { type: String, trim: true, default: '' },
    courseCode: { type: String, required: true, trim: true, uppercase: true },
    sectionId: { type: String, required: true, trim: true, index: true },
    preferredDate: { type: String, required: true, trim: true },
    startTime: { type: String, required: true, trim: true },
    endTime: { type: String, required: true, trim: true },
    notes: { type: String, trim: true, default: '' },
    status: {
      type: String,
      enum: ['Pending', 'Booked', 'Cancelled', 'Dismissed'],
      default: 'Pending',
      index: true,
    },
    bookingId: { type: String, trim: true, default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model('TeacherMakeupRequest', teacherMakeupRequestSchema);
