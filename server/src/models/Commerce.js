const mongoose = require('mongoose');
const taxSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    rate: { type: Number, required: true, min: 0, max: 100 },
    isActive: { type: Boolean, default: true },
    appliesToProducts: { type: Boolean, default: true },
    appliesToServices: { type: Boolean, default: true },
  },
  { timestamps: true }
);

module.exports = {
  Tax: mongoose.model('Tax', taxSchema),
};
