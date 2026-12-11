import { REQUIREMENTS, SEASON_OF, SOWING, inSeasonOf } from '../data/cropRequirements.js';
import { localStanding } from '../data/maharashtra.js';
import { metaFor } from '../data/cropMeta.js';
import { getModel } from './model.js';

/**
 * Crop suitability engine — explainable by construction.
 *
 * Each crop gets a score in [0,1] for every factor (temperature, water, cold, humidity,
 * altitude, pH, soil type, local practice in Maharashtra, N, P, K). The overall match is a weighted geometric mean:
 *
 *     log(match) = Σᵢ wᵢ · log(sᵢ)
 *
 * which is additive, so each factor's contribution wᵢ·log(sᵢ) is its exact Shapley value
 * against a "perfect conditions" baseline (match = 100%). Nothing is approximated, and the
 * contributions provably sum to the result — the same guarantee the Naive Bayes design
 * relied on, now applied to real-world agronomic requirements.
 *
 * Climate is evaluated over each crop's OWN growing months from 3-year ERA5 normals.
 * Irrigation covers a rainfall shortfall (but not waterlogging from excess rain).
 * N/P/K carry low weight: unlike climate, they are corrected with fertiliser.
 *
 * Seasonal rainfall outlook: ERA5 normals describe an average year, so they cannot see an
 * abnormal monsoon (e.g. an El Niño deficit). ctx.rainfallOutlook (% of normal, default 100)
 * scales the historical rainfall before the water score is computed. Only the INPUT to the
 * water factor changes — the formula, the weights and the log-sum are untouched, so the
 * explanation stays exact. At 100 every result is identical to the no-outlook case.
 */

export const RAINFALL_OUTLOOK = { min: 50, max: 120, normal: 100 };

/**
 * Water-source reliability in a deficit year — keyed by the profile's `irrigation` field.
 *
 * Normally irrigation fully covers a rainfall shortfall (credit = 1). In a deficit year the
 * source itself may run short, so the credit falls linearly from 1 at a normal year to the
 * value below at the worst allowed outlook (RAINFALL_OUTLOOK.min = 50 %). Above-normal
 * outlooks keep full credit. These are planning assumptions, not measured values — tune here.
 */
export const IRRIGATION_RELIABILITY = {
  canal: 0.6,     // reservoir-fed: releases are cut when the monsoon fails
  borewell: 0.6,  // groundwater drops, but storage buffers a single bad season
  drip: 0.6,      // drip / sprinkler record HOW water is applied, not its source;
  sprinkler: 0.6, //   assumed well / borewell-fed, the common case
  farmpond: 0.3,  // fills from the same season's rain (not yet a profile option)
  other: 0.5,     // unknown source: between the two
  rainfed: 0,     // no irrigation credit at all
};

/** Fraction of a rainfall shortfall the farm's irrigation can still cover (0–1). */
export function irrigationCredit(irrigation, outlook = RAINFALL_OUTLOOK.normal) {
  if (irrigation === 'rainfed') return 0;
  if (outlook >= RAINFALL_OUTLOOK.normal) return 1;
  const keep = IRRIGATION_RELIABILITY[irrigation] ?? IRRIGATION_RELIABILITY.other;
  const depth = (RAINFALL_OUTLOOK.normal - outlook) / (RAINFALL_OUTLOOK.normal - RAINFALL_OUTLOOK.min);
  return Math.max(keep, 1 - (1 - keep) * depth);
}

const W ={ temperature: 1.0, water: 1.0, cold: 1.0, humidity: 0.5, elevation: 0.8, ph: 0.6, soilType: 0.4, local: 0.5, N: 0.15, P: 0.15, K: 0.15 };
const FLOOR = 0.03;

/** Trapezoid membership: 0 at a / d, 1 between b and c. null bounds mean "no limit". */
function trap(v, a, b, c, d) {
  if (b != null && v < b) return a == null ? 1 : Math.max(FLOOR, (v - a) / (b - a));
  if (c != null && v > c) return d == null ? 1 : Math.max(FLOOR, (d - v) / (d - c));
  // Inside the optimum, favour the centre slightly so ideal crops don't all tie at 100%.
  if (b != null && c != null && c > b) return 1 - 0.1 * ((v - (b + c) / 2) / ((c - b) / 2)) ** 2;
  return 1;
}

const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
const r1 = (v) => Math.round(v * 10) / 10;
const status = (s) => (s >= 0.82 ? 'good' : s >= 0.5 ? 'ok' : 'poor');
const MONTH = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function seasonLabel(months) {
  return months.length === 12 ? 'all year' : `${MONTH[months[0] - 1]}–${MONTH[months.at(-1) - 1]}`;
}

/**
 * @param crop    crop key
 * @param ctx     { climate, soil:{N,P,K,ph}, irrigated, soilType, elevation }
 */
export function scoreCrop(crop, ctx) {
  const req = REQUIREMENTS[crop];
  const meta = metaFor(crop);
  const { climate, soil, irrigated, soilType } = ctx;
  const ms = req.months.map((m) => climate.months[m - 1]);
  const perennial = req.months.length === 12;
  const period = seasonLabel(req.months);
  const factors = [];

  const add = (key, label, score, value, needs, note) => {
    factors.push({ key, label, score: r1(score * 100) / 100, weight: W[key], contribution: W[key] * Math.log(score), value, needs, status: status(score), note });
  };

  // Temperature — mean over the crop's own season.
  const [ta, tb, tc, td] = req.temp;
  const T = mean(ms.map((m) => m.t));
  const sT = trap(T, ta, tb, tc, td);
  add('temperature', 'Temperature', sT, `${r1(T)} °C`, `${tb}–${tc} °C`,
    sT >= 0.85 ? `Temperature during ${period} (${r1(T)} °C) is ideal.`
      : T < tb ? `Too cold during ${period} — averages ${r1(T)} °C, needs ${tb}–${tc} °C.`
      : `Too hot during ${period} — averages ${r1(T)} °C, needs ${tb}–${tc} °C.`);

  // Water — season rainfall; rabi crops also draw on moisture stored from the monsoon.
  // The outlook scales every month's historical rain (season rain, stored monsoon moisture
  // and the dry-month count alike): a deficit monsoon also leaves less moisture for rabi.
  const [wMin, wMax, wExcess] = req.water;
  // A seasonal forecast arrives as ctx.monthFactors[0..11]: it scales only the months it
  // covers. An advisor's what-if (ctx.rainfallOutlook) scales every month, as before.
  const uniform = (ctx.rainfallOutlook ?? RAINFALL_OUTLOOK.normal) / 100;
  const rfOf = (m) => ctx.monthFactors?.[m - 1] ?? uniform;
  const rainNormal = ms.reduce((a, m) => a + m.rain, 0);
  let rain = req.months.reduce((a, m) => a + climate.months[m - 1].rain * rfOf(m), 0);
  const isRabi = SEASON_OF(crop) === 'Rabi';
  if (isRabi) {
    const monsoon = [7, 8, 9, 10].reduce((a, m) => a + climate.months[m - 1].rain * rfOf(m), 0);
    // Black / clay soils store far more monsoon moisture than sandy ones.
    const store = { black: [0.35, 200], clay: [0.35, 200], sandy: [0.1, 60] }[soilType] ?? [0.25, 150];
    rain += Math.min(store[1], store[0] * monsoon);
  }
  const wetScore = trap(rain, null, null, wMax, wExcess * 1.6);
  let dryScore = trap(rain, wMin * 0.4, wMin, null, null);
  // Perennials must also survive the dry months, not just receive enough rain overall.
  const dryMonths = climate.months.filter((m, i) => m.rain * rfOf(i + 1) < 40).length;
  // The outlook this crop actually feels over its own season (= the what-if value when uniform).
  const outlook = ctx.monthFactors
    ? (rainNormal > 0 ? Math.round((ms.reduce((a, m, i) => a + m.rain * rfOf(req.months[i]), 0) / rainNormal) * 100) : RAINFALL_OUTLOOK.normal)
    : (ctx.rainfallOutlook ?? RAINFALL_OUTLOOK.normal);
  if (req.dryMonths != null) dryScore = Math.min(dryScore, trap(dryMonths, null, null, req.dryMonths, req.dryMonths + 5));
  const covered = irrigated && !req.rainfedOnly;
  // Irrigation lifts the dry-side score towards 1 by the share of the shortfall the source
  // can still cover. credit = 1 (any normal year) reproduces full coverage exactly.
  const credit = covered ? irrigationCredit(ctx.irrigation, outlook) : 0;
  const irrigatedDry = credit >= 1 ? 1 : dryScore + credit * (1 - dryScore);
  const sW = Math.min(wetScore, covered ? irrigatedDry : dryScore);
  const shortfall = Math.max(0, wMin - rain);
  const rainValue = `${Math.round(rain)} mm` + (outlook !== RAINFALL_OUTLOOK.normal
    ? (ctx.monthFactors ? ` (forecast ${outlook}% of normal)` : ` (${outlook}% of normal)`) : '');
  const atRisk = covered && credit < 1 && dryScore < 0.85
    ? ` In a ${outlook}% rain year your water source may run short — irrigation counted at ${Math.round(credit * 100)}%.` : '';
  add('water', 'Water', sW, rainValue, `${wMin}–${wMax} mm`,
    wetScore < 0.85 ? `Too much rain (${Math.round(rain)} mm in ${period}) — risk of waterlogging and disease.`
      : dryScore < 0.85 && covered && shortfall === 0 ? `Your irrigation carries it through ${dryMonths} dry months.${atRisk}`
      : dryScore < 0.85 && !covered && shortfall === 0 ? `${dryMonths} dry months a year — needs irrigation to survive them.`
      : shortfall > 0 && covered ? `Rain gives ${Math.round(rain)} mm; your irrigation must supply about ${Math.round(shortfall)} mm more.${atRisk}`
      : shortfall > 0 ? `Rain gives only ${Math.round(rain)} mm in ${period}; crop needs ${wMin}+ mm. Needs irrigation.`
      : `Rainfall (${Math.round(rain)} mm in ${period}) meets the crop's needs.`);

  // Cold — frost-tender perennials need a mild winter; apple needs a cold one.
  if (req.cold) {
    const coldest = Math.min(...climate.months.map((m) => m.t));
    const sC = req.cold.min ? trap(coldest, req.cold.min[0], req.cold.min[1], null, null) : trap(coldest, null, null, req.cold.max[0], req.cold.max[1]);
    add('cold', req.cold.max ? 'Winter chill' : 'Winter cold', sC, `${r1(coldest)} °C`,
      req.cold.min ? `above ${req.cold.min[1]} °C` : `below ${req.cold.max[0]} °C`,
      sC >= 0.85 ? `Winter (coldest month ${r1(coldest)} °C) suits this crop.`
        : req.cold.max ? `Winters are not cold enough (${r1(coldest)} °C) — it needs a chilling period below ${req.cold.max[0]} °C.`
        : `Winters are too cold (${r1(coldest)} °C) — frost can damage this crop.`);
  }

  // Humidity — only where it matters (disease in dry-climate crops, need in tropical ones).
  if (req.humidity) {
    const [hMin, hMax] = req.humidity;
    const H = mean(ms.map((m) => m.rh));
    const sH = trap(H, hMin == null ? null : hMin - 25, hMin, hMax, hMax == null ? null : hMax + 20);
    add('humidity', 'Humidity', sH, `${Math.round(H)} %`, hMin != null ? `above ${hMin} %` : `below ${hMax} %`,
      sH >= 0.85 ? `Humidity (${Math.round(H)} %) suits the crop.`
        : hMax != null && H > hMax ? `Air is too humid (${Math.round(H)} %) — high disease pressure.`
        : `Air is too dry (${Math.round(H)} %) for this crop.`);
  }

  // Altitude — decides coffee, apple, coconut.
  if (req.elevation && ctx.elevation != null) {
    const [ea, eb, ec, ed] = req.elevation;
    const E = ctx.elevation;
    const sE = trap(E, ea, eb, ec, ed);
    add('elevation', 'Altitude', sE, `${Math.round(E)} m`, `${eb}–${ec} m`,
      sE >= 0.85 ? `Altitude (${Math.round(E)} m) suits this crop.`
        : E < eb ? `Farm is too low (${Math.round(E)} m) — grown best at ${eb}–${ec} m.`
        : `Farm is too high (${Math.round(E)} m) — grown best at ${eb}–${ec} m.`);
  }

  // Soil pH — real crop range.
  const [pa, pb] = req.ph;
  const sP = trap(soil.ph, pa - 1.2, pa, pb, pb + 1.2);
  add('ph', 'Soil pH', sP, `${soil.ph}`, `${pa}–${pb}`,
    sP >= 0.85 ? `Soil pH ${soil.ph} is right for this crop.`
      : soil.ph < pa ? `Soil is too acidic (pH ${soil.ph}) — needs ${pa}–${pb}. Lime can fix this.`
      : `Soil is too alkaline (pH ${soil.ph}) — needs ${pa}–${pb}. Gypsum / organic matter helps.`);

  // Soil type from the farm profile.
  if (soilType && soilType !== 'other') {
    const sS = req.soils.good.includes(soilType) ? 1 : req.soils.poor.includes(soilType) ? 0.5 : 0.8;
    add('soilType', 'Soil type', sS, cap(soilType), req.soils.good.map(cap).join(', '),
      sS === 1 ? `${cap(soilType)} soil is well suited.` : sS === 0.5 ? `${cap(soilType)} soil is poorly suited.` : `${cap(soilType)} soil is acceptable.`);
  }

  // Local practice — Maharashtra farms only (ctx.region from data/maharashtra.js). Climate and
  // soil rate many Deccan crops almost equally; what farmers in the region actually grow
  // (markets, factories, seed, know-how) separates them. Other states get no such factor.
  const standing = ctx.region ? localStanding(ctx.region.key, crop) : null;
  if (standing) {
    const where = ctx.region.name;
    const sL = { major: 1, grown: 0.9, other: 0.6 }[standing];
    add('local', 'Grown locally', sL,
      { major: 'Main crop', grown: 'Grown here', other: 'Rare here' }[standing], `a crop of ${where}`,
      standing === 'major' ? `One of the main crops of ${where} — markets, seed and advice are close at hand.`
        : standing === 'grown' ? `Grown in ${where}, on a smaller area than the main crops.`
        : `Few farmers in ${where} grow it — check for buyers and seed before you sow.`);
  }

  // N / P / K vs the crop's profile in the dataset (Naive Bayes class statistics). Crops the
  // dataset lacks use the profile of their closest dataset crop (req.npkLike).
  // Skipped entirely when the farmer has no soil test: guessing would bias the ranking.
  const p = getModel().params.get(req.npkLike ?? crop);
  ['N', 'P', 'K'].forEach((n, j) => {
    if (!ctx.soilKnown?.[n]) return;
    const mu = p.mean[j];
    // The synthetic data's per-crop spread is unrealistically narrow; widen it.
    const sd = Math.max(Math.sqrt(p.variance[j]), 0.25 * mu, 10);
    const z = (soil[n] - mu) / sd;
    const s = Math.max(FLOOR, 1 / (1 + (z / 3) ** 2));
    const name = { N: 'Nitrogen', P: 'Phosphorus', K: 'Potassium' }[n];
    add(n, name, s, levelWord(soil[n], n), `~${Math.round(mu)}`,
      s >= 0.85 ? `${name} level suits this crop.` : z < 0 ? `${name} is low for this crop — fertiliser will fix it.` : `${name} is more than this crop needs — reduce fertiliser.`);
  });

  const logMatch = factors.reduce((a, f) => a + f.contribution, 0);
  const match = Math.exp(logMatch);
  const season = SEASON_OF(crop);

  return {
    crop,
    label: meta.label,
    match: Math.round(match * 1000) / 10,
    rating: match >= 0.75 ? 'excellent' : match >= 0.55 ? 'good' : match >= 0.35 ? 'possible' : 'poor',
    season,
    period,
    sowing: SOWING[season],
    needsIrrigation: !covered && dryScore < 0.85,
    irrigationShortfall: Math.round(shortfall),
    irrigationCredit: Math.round(credit * 100) / 100,
    factors,
    explanation: {
      baseline: 0,
      logMatch: Math.round(logMatch * 10000) / 10000,
      exact: Math.abs(factors.reduce((a, f) => a + f.contribution, 0) - logMatch) < 1e-9,
    },
    // Notes switch to their positive wording at 0.85; only those read as strengths.
    strengths: factors.filter((f) => f.score >= 0.85 && f.weight >= 0.4).map((f) => f.note).slice(0, 3),
    concerns: factors.filter((f) => f.status !== 'good').sort((a, b) => a.contribution - b.contribution).map((f) => f.note).slice(0, 3),
    meta: { key: crop, ...meta },
  };
}

export function rankCrops(ctx, { season = null } = {}) {
  return Object.keys(REQUIREMENTS)
    .map((c) => scoreCrop(c, ctx))
    .filter((r) => !season || season === 'all' || inSeasonOf(r.crop, season.toLowerCase()))
    .sort((a, b) => b.match - a.match);
}

/**
 * Normal year vs the chosen rainfall outlook: rank and match of the leading crops in both
 * scenarios, so the UI can show which crops move up or down. Both rankings come from
 * rankCrops / scoreCrop — the outlook is the only thing that differs.
 *
 * @param ranked  the outlook ranking if the caller already has it (avoids re-scoring)
 * @returns { rainfallOutlook, top, crops: [{ crop, label, normal:{rank,match}, outlook:{rank,match}, rankChange, matchChange }] }
 *          rankChange > 0 means the crop moves UP in the chosen scenario.
 */
export function compareOutlook(ctx, { season = null, top = 5 } = {}, ranked = null) {
  const outlook = ctx.rainfallOutlook ?? RAINFALL_OUTLOOK.normal;
  const chosen = ranked ?? rankCrops(ctx, { season });
  const normal = outlook === RAINFALL_OUTLOOK.normal ? chosen : rankCrops({ ...ctx, rainfallOutlook: RAINFALL_OUTLOOK.normal }, { season });
  const position = (list) => new Map(list.map((r, i) => [r.crop, { rank: i + 1, match: r.match }]));
  const inNormal = position(normal);
  const inOutlook = position(chosen);
  const labels = new Map(chosen.map((r) => [r.crop, r.label]));
  const keys = [...new Set([...chosen.slice(0, top), ...normal.slice(0, top)].map((r) => r.crop))];
  const crops = keys.map((crop) => {
    const n = inNormal.get(crop);
    const o = inOutlook.get(crop);
    return { crop, label: labels.get(crop), normal: n, outlook: o, rankChange: n.rank - o.rank, matchChange: Math.round((o.match - n.match) * 10) / 10 };
  }).sort((a, b) => a.outlook.rank - b.outlook.rank);
  return { rainfallOutlook: outlook, top, crops };
}

function levelWord(v, n) {
  const cut = { N: [45, 90], P: [30, 70], K: [25, 60] }[n];
  return v < cut[0] ? 'Low' : v < cut[1] ? 'Medium' : 'High';
}

function cap(s) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
