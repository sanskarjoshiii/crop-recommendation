import mongoose from 'mongoose';

/**
 * Full audit record of one recommendation: inputs, the farm's climate normals, the
 * ranked crops with their factor-by-factor explanation, profit and soil advice. The
 * `context` lets customisation and "why not this crop?" re-score exactly what was shown.
 */
const predictionSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    season: { type: String, default: 'all' },
    // Expected seasonal rainfall, % of normal. Plans saved before this existed have no
    // value and are read back as 100 (they were scored on a normal year).
    rainfallOutlook: { type: Number, default: undefined },
    comparison: mongoose.Schema.Types.Mixed, // normal year vs this season: rank + match per crop
    outlook: mongoose.Schema.Types.Mixed,    // season outlook card shown with the plan (forecast source, lean, %)
    soil: { N: Number, P: Number, K: Number, ph: Number },
    levels: { N: String, P: String, K: String },
    location: { latitude: Number, longitude: Number, label: String },
    weather: {
      temperature: Number, // annual mean °C
      humidity: Number, // annual mean %
      rainfall: Number, // annual total mm
      source: String,
      window: { from: String, to: String },
    },
    context: mongoose.Schema.Types.Mixed,
    recommendations: [mongoose.Schema.Types.Mixed],
    others: [mongoose.Schema.Types.Mixed],
    risky: { type: [mongoose.Schema.Types.Mixed], default: undefined }, // popular crops that are risky this season
    constraints: {
      budgetPerAcre: { type: Number, default: null },
      maxDurationDays: { type: Number, default: null },
      preferredCrops: { type: [String], default: [] },
    },
    warnings: { type: [String], default: [] },
    // What actually happened, reported by the farmer after harvest. One report per plan;
    // it lets advisors check the advice and the rain outlook against real seasons.
    feedback: {
      type: new mongoose.Schema({
        crop: { type: String, default: null },               // crop key sown; null = did not sow
        rain: { type: String, enum: ['less', 'normal', 'more'], required: true },
        yieldPerAcre: { type: Number, min: 0, max: 1000, default: null }, // quintals
        outcome: { type: String, enum: ['good', 'ok', 'poor'], default: null },
        note: { type: String, trim: true, maxlength: 500, default: '' },
        at: { type: Date, default: Date.now },
      }, { _id: false }),
      default: undefined,
    },
  },
  { timestamps: true }
);

predictionSchema.index({ user: 1, createdAt: -1 });

export default mongoose.model('Prediction', predictionSchema);
