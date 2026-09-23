import mongoose from 'mongoose';

/**
 * The farmer's detailed location and farm record. One per user.
 *
 * Coordinates are mandatory because every weather query depends on them; the
 * administrative fields are for record-keeping, display and future regional analysis.
 */
const profileSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true, index: true },

    // Administrative location, coarse to fine.
    state: { type: String, trim: true, default: '' },
    district: { type: String, trim: true, default: '' },
    taluka: { type: String, trim: true, default: '' },
    village: { type: String, trim: true, default: '' },
    pincode: { type: String, trim: true, default: '', match: [/^$|^\d{6}$/, 'Pincode must be 6 digits'] },

    // Geographic location — what the weather service actually uses.
    latitude: { type: Number, required: true, min: -90, max: 90 },
    longitude: { type: Number, required: true, min: -180, max: 180 },
    elevation: { type: Number, default: null },
    locationSource: { type: String, enum: ['gps', 'geocoded', 'manual'], default: 'manual' },

    // Farm characteristics.
    farmSize: { type: Number, min: 0, default: 1 }, // acres
    irrigation: {
      type: String,
      enum: ['rainfed', 'canal', 'borewell', 'drip', 'sprinkler', 'other'],
      default: 'rainfed',
    },
    soilType: {
      type: String,
      enum: ['alluvial', 'black', 'red', 'laterite', 'sandy', 'clay', 'loamy', 'other'],
      default: 'other',
    },
    waterSource: { type: String, trim: true, default: '' },
    previousCrop: { type: String, trim: true, default: '' },
  },
  { timestamps: true }
);

/** Single-line location for display. */
profileSchema.virtual('locationLabel').get(function () {
  return [this.village, this.taluka, this.district, this.state].filter(Boolean).join(', ');
});

profileSchema.set('toJSON', { virtuals: true });

export default mongoose.model('Profile', profileSchema);
