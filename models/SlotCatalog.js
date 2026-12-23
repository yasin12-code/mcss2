const mongoose = require('mongoose');

const slotCatalogSchema = new mongoose.Schema(
  {
    slotId: { type: String, required: true, unique: true, trim: true, index: true },
    startTime: { type: String, required: true, trim: true },
    endTime: { type: String, required: true, trim: true },
    order: { type: Number, required: true, index: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model('SlotCatalog', slotCatalogSchema);
