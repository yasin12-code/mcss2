const mongoose = require('mongoose');

const requestDraftSchema = new mongoose.Schema(
  {
    crId: { type: String, required: true, trim: true, index: true },
    sectionId: { type: String, required: true, trim: true },
    courseCode: { type: String, trim: true, default: '' },
    date: { type: String, trim: true, default: '' },
    startTime: { type: String, trim: true, default: '' },
    endTime: { type: String, trim: true, default: '' },
    expectedAttendance: { type: Number, default: 40 },
    notes: { type: String, trim: true, default: '' },
    errorReason: { type: String, trim: true, default: '' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('RequestDraft', requestDraftSchema);
