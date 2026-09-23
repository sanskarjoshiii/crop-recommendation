import express from 'express';
import Profile from '../models/Profile.js';
import { requireAuth } from '../middleware/auth.js';
import { searchPlaces, reverseGeocode, getCurrentForecast } from '../services/weather.js';

const router = express.Router();

/** Place search for the location picker — returns state / district / taluka + coordinates. */
router.get('/places', requireAuth, async (req, res, next) => {
  try {
    const { q } = req.query;
    if (!q || q.trim().length < 2) return res.json({ results: [] });
    res.json({ results: await searchPlaces(q) });
  } catch (err) {
    next(err);
  }
});

/** Resolve browser GPS coordinates into administrative names. */
router.get('/reverse', requireAuth, async (req, res, next) => {
  try {
    const latitude = Number(req.query.latitude);
    const longitude = Number(req.query.longitude);
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
      return res.status(400).json({ error: 'Valid latitude and longitude are required' });
    }
    res.json({ result: await reverseGeocode(latitude, longitude) });
  } catch (err) {
    next(err);
  }
});

router.get('/', requireAuth, async (req, res, next) => {
  try {
    const profile = await Profile.findOne({ user: req.user._id });
    res.json({ profile });
  } catch (err) {
    next(err);
  }
});

/** Create or update the farmer's profile. */
router.put('/', requireAuth, async (req, res, next) => {
  try {
    const b = req.body ?? {};
    const latitude = Number(b.latitude);
    const longitude = Number(b.longitude);

    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
      return res.status(400).json({
        error: 'A location is required — search for your village or use your current location',
      });
    }
    if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
      return res.status(400).json({ error: 'Those coordinates are not valid' });
    }

    const update = {
      user: req.user._id,
      state: str(b.state),
      district: str(b.district),
      taluka: str(b.taluka),
      village: str(b.village),
      pincode: str(b.pincode),
      latitude,
      longitude,
      elevation: Number.isFinite(Number(b.elevation)) ? Number(b.elevation) : null,
      locationSource: ['gps', 'geocoded', 'manual'].includes(b.locationSource) ? b.locationSource : 'manual',
      farmSize: Number.isFinite(Number(b.farmSize)) && Number(b.farmSize) > 0 ? Number(b.farmSize) : 1,
      irrigation: b.irrigation ?? 'rainfed',
      soilType: b.soilType ?? 'other',
      waterSource: str(b.waterSource),
      previousCrop: str(b.previousCrop),
    };

    const profile = await Profile.findOneAndUpdate({ user: req.user._id }, update, {
      new: true,
      upsert: true,
      runValidators: true,
      setDefaultsOnInsert: true,
    });

    res.json({ profile });
  } catch (err) {
    if (err.name === 'ValidationError') {
      return res.status(400).json({ error: Object.values(err.errors)[0]?.message ?? 'Invalid profile data' });
    }
    next(err);
  }
});

/** Live conditions for the dashboard. Display only — never a model input. */
router.get('/weather', requireAuth, async (req, res, next) => {
  try {
    const profile = await Profile.findOne({ user: req.user._id });
    if (!profile) return res.status(404).json({ error: 'Set up your farm profile first' });
    res.json(await getCurrentForecast(profile.latitude, profile.longitude));
  } catch (err) {
    next(err);
  }
});

function str(v) {
  return typeof v === 'string' ? v.trim() : '';
}

export default router;
