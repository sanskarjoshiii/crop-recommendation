import mongoose from 'mongoose';

/**
 * A full audit record of one recommendation: the inputs, the resolved weather, the model's
 * output and the explanation behind it. Stored so a recommendation can be reviewed later
 * exactly as it was given, and so the history view can show how advice changed over time.
 */
const predictionSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },

    soil: {
      N: Number,
      P: Number,
      K: Number,
      ph: Number,
    },

    location: {
      latitude: Number,
      longitude: Number,
      label: String,
    },

    // Derived from ERA5, not user-entered. Stored so the prediction is reproducible.
    weather: {
      temperature: Number,
      humidity: Number,
      rainfall: Number,
      source: String,
      window: { from: String, to: String },
      annualRainfall: Number,
    },

    // Top-3 with confidence, reliability and the exact Shapley attributions.
    recommendations: [
      {
        crop: String,
        probability: Number,
        reliability: String,
        reliabilityMessage: String,
        maxAbsZ: Number,
        explanation: mongoose.Schema.Types.Mixed,
        meta: mongoose.Schema.Types.Mixed,
      },
    ],

    // Constraints applied in the customisation step, if any.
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
