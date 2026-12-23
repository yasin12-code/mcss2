const mongoose = require('mongoose');

const emailLogSchema = new mongoose.Schema(
  {
    to: { type: String, required: true, trim: true, index: true },
    subject: { type: String, required: true, trim: true },
    text: { type: String, default: '' },
    category: { type: String, default: 'system', index: true },
    status: {
      type: String,
      enum: ['queued', 'sent', 'simulated', 'failed'],
      default: 'queued',
      index: true,
    },
    latencyMs: { type: Number, default: 0 },
    error: { type: String, default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model('EmailLog', emailLogSchema);
