const mongoose = require('mongoose');
const { DAYS_OF_WEEK } = require('../config/constants');

const timetableEntrySchema = new mongoose.Schema(
  {
    roomId: { type: String, required: true, trim: true, index: true },
    dayOfWeek: { type: String, required: true, enum: DAYS_OF_WEEK, index: true },
    slotId: { type: String, required: true, trim: true },
    startTime: { type: String, required: true, trim: true },
    endTime: { type: String, required: true, trim: true },
    courseCode: { type: String, required: true, trim: true, uppercase: true },
    sectionId: { type: String, required: true, trim: true, index: true },
    instructor: { type: String, required: true, trim: true },
  },
  { timestamps: true }
);

timetableEntrySchema.index({ roomId: 1, dayOfWeek: 1, slotId: 1 }, { unique: true });
timetableEntrySchema.index({ sectionId: 1, dayOfWeek: 1 });

module.exports = mongoose.model('TimetableEntry', timetableEntrySchema);
