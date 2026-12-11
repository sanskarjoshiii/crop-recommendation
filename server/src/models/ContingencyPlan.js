import mongoose from 'mongoose';

/**
 * A district's contingency advice for an abnormal season, entered by an admin from the
 * official district plan (ICAR-CRIDA / state agriculture department). It is shown to
 * farms in that district when the season's outlook calls for it.
 *
 *   trigger  dry   less rain than usual, late onset or a long dry spell
 *            wet   too much rain or waterlogging
 *            any   general advice for the season, shown every time
 */
export const TRIGGERS = ['dry', 'wet', 'any'];
export const PLAN_SEASONS = ['kharif', 'rabi', 'zaid', 'all'];

const text = { type: String, trim: true, maxlength: 1200, default: '' };

const contingencyPlanSchema = new mongoose.Schema(
  {
    state: { type: String, required: true, trim: true },
    district: { type: String, required: true, trim: true, maxlength: 80 },
    season: { type: String, enum: PLAN_SEASONS, default: 'all' },
    trigger: { type: String, enum: TRIGGERS, required: true },
    // Advice in each app language; English is required, the others fall back to it.
    advice: { en: { ...text, required: true }, hi: text, mr: text },
    source: { type: String, trim: true, maxlength: 120, default: 'District Agriculture Contingency Plan (ICAR-CRIDA)' },
    sourceUrl: { type: String, trim: true, default: '' },
    active: { type: Boolean, default: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

contingencyPlanSchema.index({ state: 1, district: 1 });

const norm = (s) => String(s ?? '').trim().toLowerCase();

/**
 * Plans for a farm and season, with `applies` marking the ones the outlook calls for.
 * A plan for "all" seasons matches any season; trigger "any" always applies.
 */
contingencyPlanSchema.statics.forFarm = async function ({ state, district, season, lean }) {
  if (!state || !district) return [];
  const list = await this.find({ active: true, state }).lean();
  return list
    .filter((p) => norm(p.district) === norm(district) && (p.season === 'all' || season === 'all' || p.season === season))
    .map((p) => ({
      id: p._id, district: p.district, season: p.season, trigger: p.trigger, advice: p.advice,
      source: p.source, sourceUrl: p.sourceUrl, updatedAt: p.updatedAt,
      applies: p.trigger === 'any' || p.trigger === lean,
    }))
    .sort((a, b) => b.applies - a.applies);
};

export default mongoose.model('ContingencyPlan', contingencyPlanSchema);
