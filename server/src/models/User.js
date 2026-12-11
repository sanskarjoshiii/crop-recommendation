import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^\S+@\S+\.\S+$/, 'Please enter a valid email address'],
    },
    phone: { type: String, trim: true, default: '' },
    // farmer: default. advisor: KVK / agronomy staff, may run rainfall what-ifs.
    // admin: also publishes official outlooks and district plans. Bootstrap admins with
    // ADMIN_EMAILS (comma-separated) in server/.env; they can then promote others.
    role: { type: String, enum: ['farmer', 'advisor', 'admin'], default: 'farmer' },
    // Rain alerts. Off until the farmer opts in; consent is recorded with the notice version
    // they agreed to, and withdrawing clears the number kept for alerts.
    alerts: {
      channel: { type: String, enum: ['sms', 'whatsapp', null], default: null },
      phone: { type: String, trim: true, default: '' }, // +91XXXXXXXXXX
      lang: { type: String, enum: ['en', 'hi', 'mr'], default: 'en' },
      consentAt: { type: Date, default: null },
      noticeVersion: { type: String, default: '' },
      withdrawnAt: { type: Date, default: null },
    },
    // `select: false` keeps the hash out of every query result by default.
    passwordHash: { type: String, required: true, select: false },
  },
  { timestamps: true }
);

userSchema.methods.verifyPassword = function (password) {
  return bcrypt.compare(password, this.passwordHash);
};

userSchema.statics.hashPassword = function (password) {
  return bcrypt.hash(password, 10);
};

/** Role in force: ADMIN_EMAILS always wins, so the first admin needs no database edit. */
userSchema.methods.effectiveRole = function () {
  const admins = (process.env.ADMIN_EMAILS || '').split(',').map((e) => e.trim().toLowerCase()).filter(Boolean);
  return admins.includes(this.email) ? 'admin' : this.role || 'farmer';
};

/** Never leak the hash through JSON serialisation. */
userSchema.set('toJSON', {
  transform(_doc, ret) {
    delete ret.passwordHash;
    delete ret.__v;
    if (typeof _doc.effectiveRole === 'function') ret.role = _doc.effectiveRole();
    return ret;
  },
});

export default mongoose.model('User', userSchema);
