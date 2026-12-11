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
    constraints: {
      budgetPerAcre: { type: Number, default: null },
      maxDurationDays: { type: Number, default: null },
      preferredCrops: { type: [String], default: [] },
    },
    warnings: { type: [String], default: [] },
  },
  { timestamps: true }
);

predictionSchema.index({ user: 1, createdAt: -1 });

export default mongoose.model('Prediction', predictionSchema);
