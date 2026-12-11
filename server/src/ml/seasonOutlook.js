import { scoreCrop } from './suitability.js';
import { REQUIREMENTS, SEASON_OF, inSeasonOf } from '../data/cropRequirements.js';
import { summarise, FORECAST_RULES } from '../services/seasonalForecast.js';

/**
 * Season advice — ONE ranked list for the farmer.
 *
 * Every crop is scored on exactly one basis, so the number shown and its factor explanation
 * always agree (the log-sum stays exact):
 *   1. the seasonal forecast if it covers the crop's season,
 *   2. else a normal year.
 * A forecast only changes the score when it is CLEAR (FORECAST_RULES): an uncertain forecast
 * leaves normal-year advice untouched rather than nudging it in a random direction.
 *
 * Separately, every crop is stress-tested in a dry (80%) and a wet (120%) year. That gives
 * the farmer a label that holds whatever the forecast says:
 *   safe          good in a dry, normal and wet year
 *   risky         good in a normal year, but not under this season's forecast
 *   needsRain     good now, but fails if rain falls short
 *   heavyRainRisk good now, but suffers if rain is heavy
 */

export const SEASON_MONTHS = { kharif: [6, 7, 8, 9, 10], rabi: [11, 12, 1, 2, 3], zaid: [2, 3, 4, 5] };
export const STRESS = { dry: 80, wet: 120 };
export const GOOD_MATCH = 55; // the "good fit" rating threshold in suitability.js
const MIN_COVERAGE = 0.6;     // forecast must cover 60% of a crop's (rain-weighted) water season

/** Months whose rain a crop depends on: its season, plus the monsoon for rabi (stored moisture). */
function waterMonths(crop) {
  const months = REQUIREMENTS[crop].months;
  return SEASON_OF(crop) === 'Rabi' ? [...new Set([7, 8, 9, 10, ...months])] : months;
}

/** Share of a crop's normal water (by ERA5 monthly rain) that falls in `covered` months. */
function coverage(climate, months, covered) {
  const w = (m) => climate.months[m - 1].rain + 1; // +1: dry months still count a little
  const total = months.reduce((a, m) => a + w(m), 0);
  return months.filter((m) => covered.includes(m)).reduce((a, m) => a + w(m), 0) / total;
}

/** The forecast outlook for a set of months, or why there is none. */
export function outlookFor(months, climate, forecast) {
  if (!forecast) return { status: 'unavailable' };
  const s = summarise(forecast, months);
  if (!s || coverage(climate, months, s.months) < MIN_COVERAGE) {
    return { status: 'not-covered', horizon: forecast.months.at(-1)?.ym, months: s?.months ?? [] };
  }
  return { ...s, source: forecast.source, issued: forecast.issued, nextUpdate: forecast.nextUpdate, runCount: forecast.runCount, models: forecast.models ?? null };
}

/** monthFactors for scoring: the outlook's % applied to the months it covers, 1 elsewhere. */
function factorsFor(o) {
  const [lo, hi] = FORECAST_RULES.clamp;
  const f = Math.min(hi, Math.max(lo, o.pct)) / 100;
  return Array.from({ length: 12 }, (_, i) => (o.months.includes(i + 1) ? f : 1));
}

function statusOf(o) {
  if (o.status) return o.status;               // unavailable / not-covered
  if (!o.decisive) return 'dry-season';         // too little normal rain for rain to decide
  return o.lean ? 'applied' : 'no-signal';
}

/**
 * dry / wet are the crop's match if the season turns out 20% drier / wetter than its basis
 * (normal year or forecast) — so the label is about robustness around what we
 * expect, and only blames the direction that actually hurts the crop.
 */
function adviceFor(r, { normal, dry, wet }, applied) {
  if (r.match < GOOD_MATCH) return applied && normal >= GOOD_MATCH ? 'risky' : null;
  const dryHurts = dry < GOOD_MATCH && dry < r.match;
  const wetHurts = wet < GOOD_MATCH && wet < r.match;
  if (!dryHurts && !wetHurts) return 'safe';
  if (dryHurts && (!wetHurts || dry <= wet)) return 'needsRain';
  return 'heavyRainRisk';
}

/** The basis' month factors, scaled by k — "this season, but k× the rain". */
function stressed(factors, k) {
  return Array.from({ length: 12 }, (_, i) => (factors?.[i] ?? 1) * k);
}

/**
 * Rank every crop for this season.
 * @param ctx       scoring context (suitability.js)
 * @param forecast  seasonal forecast (seasonalForecast.js), or null
 * @returns { ranked, normalRanked, factorsByCrop (basis per crop, to re-score later), outlook (card) }
 */
export function rankForSeason(ctx, { season = 'all', forecast = null } = {}) {
  const base = { ...ctx, rainfallOutlook: undefined, monthFactors: undefined };
  const inSeason = (crop) => season === 'all' || inSeasonOf(crop, season);

  const rows = Object.keys(REQUIREMENTS).filter(inSeason).map((crop) => {
    const normal = scoreCrop(crop, base);
    let result = normal;
    let factors = null; // the basis as month factors (null = normal year)
    let basis;
    const o = outlookFor(waterMonths(crop), ctx.climate, forecast);
    const status = statusOf(o);
    if (status === 'applied') {
      factors = factorsFor(o);
      result = scoreCrop(crop, { ...base, monthFactors: factors });
      basis = { type: 'forecast', status, pct: o.pct, lean: o.lean, months: o.months };
    } else {
      basis = { type: 'normal', status };
    }
    const dry = scoreCrop(crop, { ...base, monthFactors: stressed(factors, STRESS.dry / 100) });
    const wet = scoreCrop(crop, { ...base, monthFactors: stressed(factors, STRESS.wet / 100) });
    const scenarios = { normal: normal.match, dry: dry.match, wet: wet.match };
    const advice = adviceFor(result, scenarios, basis.type !== 'normal');
    return { ...result, basis, scenarios, advice, _normal: normal, _factors: factors };
  });

  const ranked = rows.sort((a, b) => b.match - a.match);
  const normalRanked = rows.map((r) => r._normal).sort((a, b) => b.match - a.match);
  const factorsByCrop = {};
  ranked.forEach((r) => { r.planB = planB(r, ranked); factorsByCrop[r.crop] = r._factors; delete r._normal; delete r._factors; });

  return { ranked, normalRanked, factorsByCrop, outlook: seasonCard(ctx, season, forecast, ranked) };
}

const RISKY = new Set(['risky', 'needsRain', 'heavyRainRisk']);

/**
 * The three groups a farmer sees, all from the ranking above (nothing re-scored):
 *   best     the 3 best crops that are safe this season (falls back to the next best
 *            crops if fewer than 3 are safe, so there are always 3)
 *   backups  up to 3 more safe crops with a good match (>= GOOD_MATCH)
 *   risky    up to 3 crops a farmer here would usually consider (the region's main crops,
 *            then the normal-year top 8) that this season makes risky or a poor fit, with
 *            the reason in numbers from the same engine
 *
 * @param local  the region's main crops (data/maharashtra.js), or []
 */
export function groupForFarmer(ranked, normalRanked, { local = [] } = {}) {
  const ok = ranked.filter((r) => !RISKY.has(r.advice) && r.match >= GOOD_MATCH);
  const best = ok.slice(0, 3);
  for (const r of ranked) if (best.length < 3 && !best.includes(r)) best.push(r);
  const backups = ok.filter((r) => !best.includes(r)).slice(0, 3);

  const shown = new Set([...best, ...backups].map((r) => r.crop));
  const byCrop = new Map(ranked.map((r) => [r.crop, r]));
  const usual = [...new Set([...local, ...normalRanked.slice(0, 8).map((r) => r.crop)])];
  const risky = usual
    .map((c) => byCrop.get(c))
    .filter((r) => r && !shown.has(r.crop) && (RISKY.has(r.advice) || r.match < GOOD_MATCH))
    .slice(0, 3)
    .map((r) => ({ ...r, reason: riskReason(r) }));
  return { best, backups, risky };
}

/** Why a crop is risky, as data the client words in the farmer's language. */
function riskReason(r) {
  const sc = r.scenarios ?? {};
  if (r.advice === 'risky') return { kind: 'forecast', from: sc.normal, to: r.match };
  if (r.advice === 'needsRain') return { kind: 'dry', to: sc.dry };
  if (r.advice === 'heavyRainRisk') return { kind: 'wet', to: sc.wet };
  return { kind: 'fit', note: r.concerns?.[0] ?? null };
}

/** The headline card: the outlook over the farmer's chosen season (or the next months). */
function seasonCard(ctx, season, forecast, ranked) {
  const months = SEASON_MONTHS[season] ?? (forecast ? forecast.months.map((m) => m.month) : [6, 7, 8, 9]);
  const o = outlookFor(months, ctx.climate, forecast);
  const status = statusOf(o);
  const adjusted = ranked.filter((r) => r.basis.status === 'applied').length;
  return {
    status, season, wanted: months, adjusted,
    ...(o.status ? { horizon: o.horizon ?? null, months: o.months ?? [] } : {
      pct: o.pct, lean: o.lean, strength: o.strength, months: o.months,
      agree: o.lean === 'wet' ? o.agreeMore : o.agreeLess,
      normalMm: o.normalMm ?? null, expectedMm: o.expectedMm ?? null,
      source: o.source, issued: o.issued, nextUpdate: o.nextUpdate, runCount: o.runCount ?? null, models: o.models,
    }),
  };
}

/**
 * Plan B: if this crop could fail with less rain, the crop that holds up best in a dry
 * year instead — computed from the same engine, never invented. Prefers no longer duration.
 */
function planB(r, ranked) {
  if (r.advice !== 'needsRain' && r.advice !== 'risky') return null;
  const days = r.meta?.durationDays ?? Infinity;
  const pick = ranked
    .filter((x) => x.crop !== r.crop && x.scenarios.dry >= GOOD_MATCH && x.scenarios.dry > r.scenarios.dry)
    .sort((a, b) => ((a.meta?.durationDays ?? 0) > days) - ((b.meta?.durationDays ?? 0) > days) || b.scenarios.dry - a.scenarios.dry)[0];
  return pick ? { crop: pick.crop, label: pick.label, dryMatch: pick.scenarios.dry, durationDays: pick.meta?.durationDays ?? null } : null;
}

/**
 * One crop on a known basis (stored month factors, or null for a normal year), with the same
 * stress scenarios and label as in the ranked list — for "why not this crop?".
 */
export function describeCrop(crop, ctx, factors = null) {
  const base = { ...ctx, rainfallOutlook: undefined, monthFactors: undefined };
  const normal = scoreCrop(crop, base);
  const result = factors ? scoreCrop(crop, { ...base, monthFactors: factors }) : normal;
  const scenarios = {
    normal: normal.match,
    dry: scoreCrop(crop, { ...base, monthFactors: stressed(factors, STRESS.dry / 100) }).match,
    wet: scoreCrop(crop, { ...base, monthFactors: stressed(factors, STRESS.wet / 100) }).match,
  };
  const basis = factors ? { type: 'forecast', status: 'applied' } : { type: 'normal' };
  return { ...result, basis, scenarios, advice: adviceFor(result, scenarios, !!factors) };
}

/** Normal year vs this season: rank and match in both, for the "compare" view. */
export function compareRankings(normalRanked, ranked, top = 5) {
  const pos = (list) => new Map(list.map((r, i) => [r.crop, { rank: i + 1, match: r.match }]));
  const n = pos(normalRanked);
  const o = pos(ranked);
  const keys = [...new Set([...ranked.slice(0, top), ...normalRanked.slice(0, top)].map((r) => r.crop))];
  return keys.map((crop) => {
    const a = n.get(crop);
    const b = o.get(crop);
    return { crop, label: ranked.find((r) => r.crop === crop)?.label ?? crop, normal: a, outlook: b, rankChange: a.rank - b.rank, matchChange: Math.round((b.match - a.match) * 10) / 10 };
  }).sort((x, y) => x.outlook.rank - y.outlook.rank);
}
