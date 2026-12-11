import { scoreCrop, RAINFALL_OUTLOOK } from './suitability.js';
import { REQUIREMENTS, SEASON_OF } from '../data/cropRequirements.js';
import { summarise, classify, FORECAST_RULES } from '../services/seasonalForecast.js';

/**
 * Season advice — ONE ranked list for the farmer.
 *
 * Every crop is scored on exactly one basis, so the number shown and its factor explanation
 * always agree (the log-sum stays exact):
 *   1. an official outlook (IMD, entered by an admin) if it covers the crop's season,
 *   2. else the ECMWF seasonal forecast if it covers the crop's season,
 *   3. else a normal year.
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

/**
 * The outlook for a set of months, from the best available source.
 * Official outlooks win when they cover the months; otherwise the model forecast.
 */
export function outlookFor(months, climate, { official = [], forecast = null }) {
  for (const o of official) {
    const covered = months.filter((m) => o.months.includes(m));
    if (!covered.length || coverage(climate, months, covered) < MIN_COVERAGE) continue;
    return {
      ...classify(o.expectedPct, o.chanceLess / 100, o.chanceMore / 100),
      months: covered, decisive: true, sourceType: 'official',
      source: o.source, sourceUrl: o.sourceUrl || null, title: o.title,
      issued: o.issuedOn ? new Date(o.issuedOn).toISOString().slice(0, 10) : null,
      nextUpdate: o.nextUpdate ? new Date(o.nextUpdate).toISOString().slice(0, 10) : null,
    };
  }
  if (!forecast) return { status: 'unavailable' };
  const s = summarise(forecast, months);
  if (!s || coverage(climate, months, s.months) < MIN_COVERAGE) {
    return { status: 'not-covered', horizon: forecast.months.at(-1)?.ym, months: s?.months ?? [] };
  }
  return { ...s, sourceType: 'model', source: forecast.source, issued: forecast.issued, nextUpdate: forecast.nextUpdate, runCount: forecast.runCount };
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
 * (normal year, forecast or what-if) — so the label is about robustness around what we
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
 * @param ctx      scoring context (suitability.js); ctx.rainfallOutlook ≠ 100 = advisor what-if
 * @param sources  { official: [...], forecast } — either may be empty/null
 * @returns { ranked, normalRanked, factorsByCrop (basis per crop, to re-score later), outlook (card), mode }
 */
export function rankForSeason(ctx, { season = 'all', official = [], forecast = null } = {}) {
  const whatIf = ctx.rainfallOutlook != null && ctx.rainfallOutlook !== RAINFALL_OUTLOOK.normal;
  const base = { ...ctx, rainfallOutlook: undefined, monthFactors: undefined };
  const inSeason = (crop) => season === 'all' || SEASON_OF(crop).toLowerCase() === season;

  const rows = Object.keys(REQUIREMENTS).filter(inSeason).map((crop) => {
    const normal = scoreCrop(crop, base);

    let result = normal;
    let factors = null; // the basis as month factors (null = normal year)
    let basis = { type: 'normal', status: 'unavailable' };
    if (whatIf) {
      result = scoreCrop(crop, ctx);
      factors = Array(12).fill(ctx.rainfallOutlook / 100);
      basis = { type: 'whatif', pct: ctx.rainfallOutlook };
    } else {
      const o = outlookFor(waterMonths(crop), ctx.climate, { official, forecast });
      const status = statusOf(o);
      if (status === 'applied') {
        factors = factorsFor(o);
        result = scoreCrop(crop, { ...base, monthFactors: factors });
        basis = { type: o.sourceType, status, pct: o.pct, lean: o.lean, months: o.months };
      } else {
        basis = { type: 'normal', status };
      }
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

  return { ranked, normalRanked, factorsByCrop, outlook: seasonCard(ctx, season, whatIf, { official, forecast }, ranked), mode: whatIf ? 'whatif' : 'forecast' };
}

/** The headline card: the outlook over the farmer's chosen season (or the next months). */
function seasonCard(ctx, season, whatIf, sources, ranked) {
  if (whatIf) return { status: 'whatif', pct: ctx.rainfallOutlook };
  const months = SEASON_MONTHS[season]
    ?? (sources.forecast ? sources.forecast.months.map((m) => m.month) : [6, 7, 8, 9]);
  const o = outlookFor(months, ctx.climate, sources);
  const status = statusOf(o);
  const adjusted = ranked.filter((r) => r.basis.status === 'applied').length;
  return {
    status, season, wanted: months, adjusted,
    ...(o.status ? { horizon: o.horizon ?? null, months: o.months ?? [] } : {
      pct: o.pct, lean: o.lean, strength: o.strength, months: o.months,
      agree: o.lean === 'wet' ? o.agreeMore : o.agreeLess,
      normalMm: o.normalMm ?? null, expectedMm: o.expectedMm ?? null,
      sourceType: o.sourceType, source: o.source, sourceUrl: o.sourceUrl ?? null, title: o.title ?? null,
      issued: o.issued, nextUpdate: o.nextUpdate, runCount: o.runCount ?? null,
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
  const whatIf = ctx.rainfallOutlook != null && ctx.rainfallOutlook !== RAINFALL_OUTLOOK.normal;
  const f = whatIf ? Array(12).fill(ctx.rainfallOutlook / 100) : factors;
  const normal = scoreCrop(crop, base);
  const result = f ? scoreCrop(crop, { ...base, monthFactors: f }) : normal;
  const scenarios = {
    normal: normal.match,
    dry: scoreCrop(crop, { ...base, monthFactors: stressed(f, STRESS.dry / 100) }).match,
    wet: scoreCrop(crop, { ...base, monthFactors: stressed(f, STRESS.wet / 100) }).match,
  };
  const basis = whatIf ? { type: 'whatif', pct: ctx.rainfallOutlook } : f ? { type: 'forecast', status: 'applied' } : { type: 'normal' };
  return { ...result, basis, scenarios, advice: adviceFor(result, scenarios, !!f) };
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
