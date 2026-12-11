import express from 'express';
import mongoose from 'mongoose';
import Profile from '../models/Profile.js';
import Prediction from '../models/Prediction.js';
import { requireAuth } from '../middleware/auth.js';
import { getStats } from '../ml/model.js';
import { scoreCrop, RAINFALL_OUTLOOK } from '../ml/suitability.js';
import { rankForSeason, compareRankings, describeCrop } from '../ml/seasonOutlook.js';
import { getSeasonalForecast } from '../services/seasonalForecast.js';
import SeasonOutlook from '../models/SeasonOutlook.js';
import ContingencyPlan from '../models/ContingencyPlan.js';
import { REQUIREMENTS, TYPICAL_PH } from '../data/cropRequirements.js';
import { getClimatology } from '../services/weather.js';
import { applyConstraints, constraintBounds } from '../services/economics.js';
import { buildSoilAdvice } from '../services/soilAdvice.js';
import { normaliseSoil } from '../services/soilScale.js';
import { getPrices, estimateProfit, REFERENCE_PRICES } from '../services/market.js';
import { metaFor, CROP_META, CROP_KEYS } from '../data/cropMeta.js';

const router = express.Router();
const SEASONS = ['all', 'kharif', 'rabi', 'zaid', 'orchard'];

router.get('/meta', (req, res) => {
  res.json({
    model: getStats(),
    seasons: SEASONS,
    crops: Object.entries(CROP_META).map(([key, m]) => ({ key, ...m })),
    bounds: constraintBounds(),
    typicalPh: TYPICAL_PH,
    livePrices: !!process.env.DATA_GOV_API_KEY,
  });
});

/**
 * Expected seasonal rainfall as % of normal. Optional: missing / empty means a normal year.
 * Anything else must be a number in [50, 120]; out-of-range input is rejected, not clamped.
 */
export function parseRainfallOutlook(v) {
  if (v == null || v === '') return RAINFALL_OUTLOOK.normal;
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
  if (!Number.isFinite(n) || n < RAINFALL_OUTLOOK.min || n > RAINFALL_OUTLOOK.max) {
    throw Object.assign(new Error(
      `rainfallOutlook must be a number from ${RAINFALL_OUTLOOK.min} to ${RAINFALL_OUTLOOK.max} (percent of normal seasonal rainfall; 100 = normal year)`,
    ), { status: 400 });
  }
  return n;
}

/** Builds the scoring context from a profile and the farmer's soil input. */
async function buildContext(profile, body = {}) {
  const rainfallOutlook = parseRainfallOutlook(body.rainfallOutlook);
  const input = body.soil ?? body;
  const { soil, levels } = normaliseSoil(input);
  const has = (v) => v != null && v !== '' && !(typeof v === 'object' && !v.level && (v.value == null || v.value === ''));
  const soilKnown = { N: has(input.N), P: has(input.P), K: has(input.K), ph: has(input.ph) };

  const ph = Number(input.ph);
  soil.ph = soilKnown.ph && Number.isFinite(ph) ? ph : TYPICAL_PH[profile.soilType] ?? 7;
  if (soil.ph < 3.5 || soil.ph > 10) throw Object.assign(new Error('Soil pH must be between 3.5 and 10'), { status: 400 });

  const climate = await getClimatology(profile.latitude, profile.longitude);
  return {
    climate,
    soil,
    levels,
    soilKnown,
    irrigated: profile.irrigation !== 'rainfed',
    irrigation: profile.irrigation,
    soilType: profile.soilType,
    elevation: profile.elevation ?? climate.elevation,
    state: profile.state,
    farmSize: profile.farmSize || 1,
    rainfallOutlook,
  };
}

function enrich(result, ctx, prices) {
  const meta = metaFor(result.crop);
  return {
    ...result,
    profit: estimateProfit(meta, prices[result.crop], result.match, ctx.farmSize),
    soilAdvice: buildSoilAdvice(ctx.soil, ctx.levels, result.crop, meta.label, {
      soilType: ctx.soilType, tested: ctx.soilKnown, farmSize: ctx.farmSize,
    }),
  };
}

router.post('/', requireAuth, async (req, res, next) => {
  try {
    const profile = await Profile.findOne({ user: req.user._id });
    if (!profile) return res.status(400).json({ error: 'Set up your farm first' });

    const season = SEASONS.includes(req.body?.season) ? req.body.season : 'all';
    let ctx;
    try {
      ctx = await buildContext(profile, req.body);
    } catch (err) {
      if (err.status === 400) return res.status(400).json({ error: err.message });
      return res.status(503).json({ error: 'Could not get climate data for your location right now. Please try again in a minute.' });
    }

    // Forecast sources. Neither is allowed to fail the recommendation: without them the farmer
    // simply gets normal-year advice, and the card says why.
    const [official, forecast] = await Promise.all([
      SeasonOutlook.inForce(profile.state).catch(() => []),
      getSeasonalForecast(profile.latitude, profile.longitude).catch((err) => {
        console.warn('  [forecast] unavailable:', err.message);
        return null;
      }),
    ]);
    const sources = { official, forecast };
    const season0 = rankForSeason(ctx, { season, ...sources });
    const { ranked, normalRanked, outlook, mode } = season0;
    // Customise and "why not this crop?" re-score every crop on the basis it was shown with.
    const { factorsByCrop } = season === 'all' ? season0 : rankForSeason(ctx, { season: 'all', ...sources });
    const changed = mode === 'whatif' || outlook.adjusted > 0 || ranked.some((r) => r.basis.status === 'applied');
    const comparison = changed
      ? { rainfallOutlook: ctx.rainfallOutlook, mode, top: 5, crops: compareRankings(normalRanked, ranked, 5) }
      : null;

    const prices = await getPrices(ranked.slice(0, 8).map((r) => r.crop), ctx.state);
    const recommendations = ranked.slice(0, 3).map((r) => enrich(r, ctx, prices));
    const others = ranked.slice(3, 8).map((r) => ({
      crop: r.crop, label: r.label, match: r.match, rating: r.rating, season: r.season,
      concern: r.concerns[0] ?? null, advice: r.advice, basis: r.basis,
      profit: estimateProfit(metaFor(r.crop), prices[r.crop], r.match, ctx.farmSize),
    }));

    // District contingency advice, called for by the season's lean (or the advisor's what-if).
    const lean = mode === 'whatif'
      ? (ctx.rainfallOutlook < RAINFALL_OUTLOOK.normal ? 'dry' : 'wet')
      : outlook.status === 'applied' ? outlook.lean : null;
    const contingency = await ContingencyPlan.forFarm({ state: profile.state, district: profile.district, season, lean }).catch(() => []);

    const warnings = [];
    if (recommendations[0].match < 35) {
      warnings.push('No crop in our list suits this farm well. Talk to your local Krishi Vigyan Kendra before sowing.');
    }
    if (!ctx.soilKnown.N && !ctx.soilKnown.P && !ctx.soilKnown.K) {
      warnings.push('No soil test entered — results are based on climate, soil type and typical pH. A Soil Health Card test makes them more precise.');
    }

    const { climate, ...rest } = ctx;
    const record = await Prediction.create({
      user: req.user._id,
      soil: ctx.soil,
      levels: ctx.levels,
      season,
      rainfallOutlook: ctx.rainfallOutlook,
      comparison,
      outlook,
      contingency,
      location: { latitude: profile.latitude, longitude: profile.longitude, label: profile.locationLabel },
      weather: {
        temperature: climate.meanTemp, humidity: climate.meanHumidity, rainfall: climate.annualRain,
        source: climate.source, window: climate.window,
      },
      context: { ...rest, months: climate.months, elevation: ctx.elevation, basisFactors: factorsByCrop },
      recommendations,
      others,
      warnings,
    });

    res.json(shape(record));
  } catch (err) {
    next(err);
  }
});

function contextOf(record) {
  const c = record.context;
  return { ...c, climate: { months: c.months } };
}

/**
 * Score one crop exactly as it was shown: with the forecast factors stored for it (if any).
 * Plans saved before forecasts existed have no basisFactors and re-score as before.
 */
function scoreAsShown(crop, ctx) {
  const factors = ctx.basisFactors?.[crop];
  return scoreCrop(crop, factors && !(ctx.rainfallOutlook && ctx.rainfallOutlook !== RAINFALL_OUTLOOK.normal)
    ? { ...ctx, rainfallOutlook: undefined, monthFactors: factors }
    : ctx);
}

function shape(r) {
  return {
    id: r._id,
    createdAt: r.createdAt,
    season: r.season,
    rainfallOutlook: r.rainfallOutlook ?? RAINFALL_OUTLOOK.normal,
    comparison: r.comparison ?? null,
    outlook: r.outlook ?? null,
    contingency: r.contingency ?? [],
    soil: r.soil,
    levels: r.levels,
    soilKnown: r.context?.soilKnown,
    irrigation: r.context?.irrigation,
    location: r.location,
    climate: { ...r.weather, months: r.context?.months, elevation: r.context?.elevation },
    recommendations: r.recommendations,
    others: r.others,
    warnings: r.warnings,
    constraints: r.constraints,
    feedback: r.feedback ?? null,
  };
}

/** History with simple analytics (Phase 5). Declared before /:id. */
router.get('/history', requireAuth, async (req, res, next) => {
  try {
    const records = await Prediction.find({ user: req.user._id }).sort({ createdAt: -1 }).limit(50).lean();
    const counts = {};
    for (const r of records) {
      const top = r.recommendations?.[0];
      if (top) counts[top.crop] = (counts[top.crop] ?? 0) + 1;
    }
    res.json({
      history: records.map((r) => ({
        id: r._id,
        createdAt: r.createdAt,
        season: r.season ?? 'all',
        rainfallOutlook: r.rainfallOutlook ?? RAINFALL_OUTLOOK.normal,
        outlook: r.outlook ? { status: r.outlook.status, lean: r.outlook.lean ?? null, pct: r.outlook.pct ?? null } : null,
        soil: r.soil,
        location: r.location,
        reported: !!r.feedback,
        top: (r.recommendations ?? []).map((x) => ({
          crop: x.crop,
          label: metaFor(x.crop).label,
          match: x.match ?? Math.round((x.probability ?? 0) * 100),
          profitPerAcre: x.profit?.profitPerAcre ?? null,
        })),
      })),
      analytics: {
        total: records.length,
        topCrops: Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([crop, n]) => ({ crop, label: metaFor(crop).label, n })),
        soilTrend: records.slice().reverse().map((r) => ({ date: r.createdAt, ...r.soil })),
      },
    });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', requireAuth, async (req, res, next) => {
  try {
    const r = await Prediction.findOne({ _id: req.params.id, user: req.user._id });
    if (!r) return res.status(404).json({ error: 'Not found' });
    res.json(shape(r));
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', requireAuth, async (req, res, next) => {
  try {
    const r = await Prediction.deleteOne({ _id: req.params.id, user: req.user._id });
    if (!r.deletedCount) return res.status(404).json({ error: 'Not found' });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

/** After harvest: what was sown, how the rain turned out, and how it went. */
router.put('/:id/feedback', requireAuth, async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ error: 'Not found' });
    const b = req.body ?? {};
    const crop = b.crop === null || b.crop === '' ? null : String(b.crop);
    if (crop !== null && !CROP_KEYS.includes(crop)) return res.status(400).json({ error: 'Choose the crop you sowed' });
    if (!['less', 'normal', 'more'].includes(b.rain)) return res.status(400).json({ error: 'Tell us how the rain was' });
    let yieldPerAcre = null;
    let outcome = null;
    if (crop) {
      if (b.yieldPerAcre !== undefined && b.yieldPerAcre !== null && b.yieldPerAcre !== '') {
        yieldPerAcre = Number(b.yieldPerAcre);
        if (!Number.isFinite(yieldPerAcre) || yieldPerAcre < 0 || yieldPerAcre > 1000) return res.status(400).json({ error: 'Yield must be between 0 and 1000 quintals per acre' });
      }
      if (!['good', 'ok', 'poor'].includes(b.outcome)) return res.status(400).json({ error: 'Tell us how the crop did' });
      outcome = b.outcome;
    }
    const note = String(b.note ?? '').trim();
    if (note.length > 500) return res.status(400).json({ error: 'Keep the note under 500 characters' });

    const r = await Prediction.findOneAndUpdate(
      { _id: req.params.id, user: req.user._id },
      { feedback: { crop, rain: b.rain, yieldPerAcre, outcome, note, at: new Date() } },
      { new: true, runValidators: true }
    );
    if (!r) return res.status(404).json({ error: 'Not found' });
    res.json({ feedback: r.feedback });
  } catch (err) {
    next(err);
  }
});

/** Re-rank all 22 crops by budget, duration, preference and profit. */
router.post('/:id/customize', requireAuth, async (req, res, next) => {
  try {
    const record = await Prediction.findOne({ _id: req.params.id, user: req.user._id });
    if (!record?.context) return res.status(404).json({ error: 'Recommendation not found' });

    const ctx = contextOf(record);
    const budgetPerAcre = numberOrNull(req.body?.budgetPerAcre);
    const maxDurationDays = numberOrNull(req.body?.maxDurationDays);
    const preferredCrops = Array.isArray(req.body?.preferredCrops) ? req.body.preferredCrops : [];
    const farmSize = numberOrNull(req.body?.farmSize) ?? ctx.farmSize ?? 1;

    const ranked = Object.keys(REQUIREMENTS).map((c) => scoreAsShown(c, ctx)).sort((a, b) => b.match - a.match);
    const prices = await getPrices(ranked.map((r) => r.crop), ctx.state);
    const result = applyConstraints(ranked.map((r) => ({ crop: r.crop, match: r.match })), {
      budgetPerAcre, maxDurationDays, preferredCrops, farmSize,
    }, prices);

    record.constraints = { budgetPerAcre, maxDurationDays, preferredCrops };
    await record.save();
    res.json(result);
  } catch (err) {
    next(err);
  }
});

/** "Why not this crop?" — full explanation for any crop against a stored result. */
router.get('/:id/explain/:crop', requireAuth, async (req, res, next) => {
  try {
    const record = await Prediction.findOne({ _id: req.params.id, user: req.user._id });
    if (!record?.context) return res.status(404).json({ error: 'Recommendation not found' });
    const crop = req.params.crop.toLowerCase();
    if (!REQUIREMENTS[crop]) return res.status(404).json({ error: 'Unknown crop' });

    const ctx = contextOf(record);
    const prices = await getPrices([crop], ctx.state);
    // Legacy plans (no stored basis) are described on their what-if or a normal year.
    const described = ctx.basisFactors ? describeCrop(crop, ctx, ctx.basisFactors[crop] ?? null) : scoreAsShown(crop, ctx);
    res.json(enrich(described, ctx, prices));
  } catch (err) {
    next(err);
  }
});

/** Reference prices — shown on the market page even without an API key. */
router.get('/market/prices', requireAuth, async (req, res, next) => {
  try {
    const profile = await Profile.findOne({ user: req.user._id });
    const prices = await getPrices(Object.keys(REFERENCE_PRICES), profile?.state ?? '');
    res.json({ prices: Object.values(prices).map((p) => ({ ...p, label: metaFor(p.crop).label })), live: !!process.env.DATA_GOV_API_KEY });
  } catch (err) {
    next(err);
  }
});

function numberOrNull(v) {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : null;
}

export default router;
