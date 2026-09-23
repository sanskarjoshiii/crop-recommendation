import express from 'express';
import Profile from '../models/Profile.js';
import Prediction from '../models/Prediction.js';
import { requireAuth } from '../middleware/auth.js';
import { getModel, getRanges, getStats } from '../ml/model.js';
import { FEATURES, SOIL_FEATURES, FEATURE_LABELS, FEATURE_UNITS } from '../ml/dataset.js';
import { getSeasonalConditions } from '../services/weather.js';
import { applyConstraints, constraintBounds } from '../services/economics.js';
import { buildSoilAdvice } from '../services/soilAdvice.js';
import { metaFor, CROP_META } from '../data/cropMeta.js';

const router = express.Router();

/** Everything the UI needs to render forms and sliders, derived from the data itself. */
router.get('/meta', (req, res) => {
  const ranges = getRanges();
  res.json({
    model: getStats(),
    soilInputs: SOIL_FEATURES.map((f) => ({
      key: f,
      label: FEATURE_LABELS[f],
      unit: FEATURE_UNITS[f],
      min: round(ranges[f].min, 1),
      max: round(ranges[f].max, 1),
    })),
    featureRanges: ranges,
    crops: Object.entries(CROP_META).map(([key, m]) => ({ key, ...m })),
    bounds: constraintBounds(),
  });
});

/**
 * The main prediction endpoint.
 *
 * Soil comes from the user; weather is derived from their saved coordinates. Returns the
 * top 3 crops, each with exact Shapley attributions, an absolute reliability assessment,
 * and soil improvement guidance for the leading recommendation.
 */
router.post('/', requireAuth, async (req, res, next) => {
  try {
    const profile = await Profile.findOne({ user: req.user._id });
    if (!profile) {
      return res.status(400).json({ error: 'Set up your farm profile before requesting a recommendation' });
    }

    const soil = {};
    const ranges = getRanges();
    for (const f of SOIL_FEATURES) {
      const v = Number(req.body?.[f]);
      if (!Number.isFinite(v)) {
        return res.status(400).json({ error: `${FEATURE_LABELS[f]} is required` });
      }
      // The model has no support outside the training envelope; refuse rather than
      // extrapolate and return a confident-looking but meaningless answer.
      const { min, max } = ranges[f];
      if (v < min || v > max) {
        return res.status(400).json({
          error:
            `${FEATURE_LABELS[f]} of ${v}${FEATURE_UNITS[f] ? ' ' + FEATURE_UNITS[f] : ''} is outside the ` +
            `range this model was trained on (${round(min, 1)}–${round(max, 1)}). Please check the value.`,
        });
      }
      soil[f] = v;
    }

    let weather;
    try {
      weather = await getSeasonalConditions(profile.latitude, profile.longitude);
    } catch {
      return res.status(503).json({
        error: 'Could not retrieve climate data for your location right now. Please try again shortly.',
      });
    }

    const warnings = [];
    for (const f of ['temperature', 'humidity', 'rainfall']) {
      const { min, max } = ranges[f];
      if (weather[f] < min || weather[f] > max) {
        warnings.push(
          `The ${f} derived for your location (${weather[f]} ${FEATURE_UNITS[f]}) falls outside the range ` +
          `covered by the training data (${round(min, 1)}–${round(max, 1)}). None of the 22 crops in this ` +
          `system may be well suited to rainfed cultivation here.`
        );
      }
    }

    const model = getModel();
    const x = FEATURES.map((f) =>
      SOIL_FEATURES.includes(f) ? soil[f] : weather[f]
    );

    const top = model.predictTopK(x, 3);
    const recommendations = top.map(({ crop, probability }) => {
      const explanation = model.explain(x, crop);
      const fit = model.assess(x, crop);
      return {
        crop,
        probability: round(probability, 4),
        reliability: fit.level,
        reliabilityMessage: fit.message,
        maxAbsZ: fit.maxAbsZ,
        explanation,
        meta: { key: crop, ...metaFor(crop) },
      };
    });

    if (recommendations[0].reliability === 'low') {
      warnings.push(
        'The leading recommendation is a weak match for these conditions — see the reliability note on the card.'
      );
    }

    const soilAdvice = buildSoilAdvice(
      soil,
      recommendations[0].explanation,
      recommendations[0].meta.label
    );

    const record = await Prediction.create({
      user: req.user._id,
      soil,
      location: {
        latitude: profile.latitude,
        longitude: profile.longitude,
        label: profile.locationLabel,
      },
      weather: {
        temperature: weather.temperature,
        humidity: weather.humidity,
        rainfall: weather.rainfall,
        source: weather.meta.source,
        window: weather.meta.window,
        annualRainfall: weather.meta.annualRainfall,
      },
      recommendations,
      warnings,
    });

    res.json({
      id: record._id,
      soil,
      weather,
      location: { label: profile.locationLabel, latitude: profile.latitude, longitude: profile.longitude },
      recommendations,
      soilAdvice,
      warnings,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * Customisation step: re-rank against budget, duration and crop preference.
 *
 * Scores all 22 crops, not just the original three — the best agronomic match is often
 * not the best choice once capital and time are accounted for.
 */
router.post('/:id/customize', requireAuth, async (req, res, next) => {
  try {
    const record = await Prediction.findOne({ _id: req.params.id, user: req.user._id });
    if (!record) return res.status(404).json({ error: 'Recommendation not found' });

    const profile = await Profile.findOne({ user: req.user._id });

    const budgetPerAcre = numberOrNull(req.body?.budgetPerAcre);
    const maxDurationDays = numberOrNull(req.body?.maxDurationDays);
    const preferredCrops = Array.isArray(req.body?.preferredCrops) ? req.body.preferredCrops : [];
    const farmSize = numberOrNull(req.body?.farmSize) ?? profile?.farmSize ?? 1;

    // Recompute the full posterior from the stored inputs so the customisation is
    // consistent with the recommendation it refines.
    const x = FEATURES.map((f) =>
      SOIL_FEATURES.includes(f) ? record.soil[f] : record.weather[f]
    );
    const model = getModel();
    const probabilities = model.probabilities(x);

    // Absolute agronomic fit per crop, alongside the (very peaked) posterior.
    const candidates = model.classes.map((crop) => ({
      crop,
      probability: probabilities.get(crop),
      maxAbsZ: model.assess(x, crop).maxAbsZ,
    }));

    const result = applyConstraints(candidates, {
      budgetPerAcre,
      maxDurationDays,
      preferredCrops,
      farmSize,
    });

    record.constraints = { budgetPerAcre, maxDurationDays, preferredCrops };
    await record.save();

    res.json(result);
  } catch (err) {
    next(err);
  }
});

/** Explanation for any crop against a stored prediction — powers "why not this one?". */
router.get('/:id/explain/:crop', requireAuth, async (req, res, next) => {
  try {
    const record = await Prediction.findOne({ _id: req.params.id, user: req.user._id });
    if (!record) return res.status(404).json({ error: 'Recommendation not found' });

    const crop = req.params.crop.toLowerCase();
    const model = getModel();
    if (!model.classes.includes(crop)) return res.status(404).json({ error: 'Unknown crop' });

    const x = FEATURES.map((f) => (SOIL_FEATURES.includes(f) ? record.soil[f] : record.weather[f]));
    const explanation = model.explain(x, crop);
    const fit = model.assess(x, crop);

    res.json({
      crop,
      explanation,
      reliability: fit.level,
      reliabilityMessage: fit.message,
      probability: round(model.probabilities(x).get(crop), 4),
      meta: { key: crop, ...metaFor(crop) },
      soilAdvice: buildSoilAdvice(record.soil, explanation, metaFor(crop).label),
    });
  } catch (err) {
    next(err);
  }
});

router.get('/history', requireAuth, async (req, res, next) => {
  try {
    const records = await Prediction.find({ user: req.user._id })
      .sort({ createdAt: -1 })
      .limit(20)
      .lean();

    res.json({
      history: records.map((r) => ({
        id: r._id,
        createdAt: r.createdAt,
        soil: r.soil,
        weather: r.weather,
        location: r.location,
        top: (r.recommendations ?? []).map((x) => ({
          crop: x.crop,
          // Display name, so history matches the labels used everywhere else.
          label: metaFor(x.crop).label,
          probability: x.probability,
          reliability: x.reliability,
        })),
      })),
    });
  } catch (err) {
    next(err);
  }
});

function numberOrNull(v) {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function round(v, p) {
  const f = 10 ** p;
  return Math.round(v * f) / f;
}

export default router;
