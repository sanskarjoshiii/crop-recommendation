import mongoose from 'mongoose';

/**
 * Every alert attempt, one row per user and alert key. The unique index is what stops a
 * farmer getting the same alert twice when the job or the admin button runs again.
 */
const alertLogSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    key: { type: String, required: true },           // e.g. outlook:<id>, forecast:2026-12-05:zaid
    channel: { type: String, enum: ['sms', 'whatsapp'], required: true },
    provider: { type: String, required: true },      // log | twilio
    status: { type: String, enum: ['sent', 'logged', 'failed'], required: true },
    error: { type: String, default: '' },
    message: { type: String, required: true },
  },
  { timestamps: true }
);

alertLogSchema.index({ user: 1, key: 1 }, { unique: true });

export default mongoose.model('AlertLog', alertLogSchema);
