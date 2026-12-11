import mongoose from 'mongoose';

/**
 * An official seasonal rainfall outlook (e.g. IMD's Long Range Forecast), entered by an
 * admin. It takes precedence over the model forecast for the months it covers.
 *
 * IMD publishes, per region: the expected rainfall as % of the Long Period Average and the
 * probability of each category. We keep the two numbers farmers can act on:
 *   chanceLess  P(below normal) + P(deficient)
 *   chanceMore  P(above normal) + P(excess)
 */
const seasonOutlookSchema = new mongoose.Schema(
  {
    region: { type: String, required: true, trim: true, default: 'India' }, // 'India' or a state name
    title: { type: String, required: true, trim: true, maxlength: 120 },
    months: {
      type: [Number],
      required: true,
      validate: { validator: (a) => a.length > 0 && a.every((m) => Number.isInteger(m) && m >= 1 && m <= 12), message: 'Months must be 1–12' },
    },
    expectedPct: { type: Number, required: true, min: 50, max: 150 },
    chanceLess: { type: Number, required: true, min: 0, max: 100 },
    chanceMore: { type: Number, required: true, min: 0, max: 100 },
    source: { type: String, required: true, trim: true, default: 'IMD Long Range Forecast' },
    sourceUrl: { type: String, trim: true, default: '' },
    issuedOn: { type: Date, required: true },
    nextUpdate: { type: Date, default: null },
    validUntil: { type: Date, required: true }, // last day it applies (end of its season)
    active: { type: Boolean, default: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

seasonOutlookSchema.pre('validate', function (next) {
  if (this.chanceLess + this.chanceMore > 100) this.invalidate('chanceMore', 'Chances of less and more rain cannot add up to more than 100%');
  next();
});

/** Outlooks in force for a farm: its state's first, then all-India; newest first. */
seasonOutlookSchema.statics.inForce = function (state, now = new Date()) {
  const regions = ['India', ...(state ? [state] : [])];
  return this.find({ active: true, region: { $in: regions }, validUntil: { $gte: now } })
    .sort({ issuedOn: -1 })
    .lean()
    .then((list) => list.sort((a, b) => (b.region !== 'India') - (a.region !== 'India')));
};

export default mongoose.model('SeasonOutlook', seasonOutlookSchema);
