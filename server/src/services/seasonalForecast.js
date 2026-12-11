/**
 * Seasonal rainfall forecast — ECMWF SEAS5 via Open-Meteo (free, no API key).
 *
 * WHY NOT RAW TOTALS: a seasonal model has its own climate, wetter or drier than reality at
 * any grid point. Comparing its raw rain with our ERA5 normals reports that bias as a
 * "drought" or "flood". ECMWF instead publishes each month's anomaly against the model's
 * OWN hindcast climate, so
 *
 *     model normal  = ensemble mean − anomaly
 *     % of normal   = Σ ensemble mean / Σ model normal        (over the months that matter)
 *
 * is calibrated. The 51 daily ensemble runs say how much the forecast agrees with itself:
 * the share of runs whose season total lands on the same side of normal.
 *
 * Only whole calendar months fully inside the daily horizon are used (the first, partial
 * month is dropped). The forecast is issued monthly (ECMWF, around the 5th), so a 12-hour
 * cache is plenty and keeps us well inside the free API's limits.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const URL_BASE = 'https://seasonal-api.open-meteo.com/v1/seasonal';
const DISK_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../.cache');
const TTL_MS = 12 * 3600 * 1000;
const memo = new Map();

/** Decision thresholds — one place to tune them. */
export const FORECAST_RULES = {
  minNormalRainMm: 100, // below this the season is dry anyway: rainfall doesn't decide it
  leanPct: 10,          // at least 10% away from normal before the advice changes
  agreement: 0.65,      // and at least 65% of the ensemble runs on the same side
  strongPct: 20,        // "likely" wording: 20%+ away and 80%+ of runs agreeing
  strongAgreement: 0.8,
  clamp: [50, 150],     // scenario factor limits when the forecast is applied to scoring
};

async function getJson(url) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 30000);
  try {
    const res = await fetch(url, { signal: ctl.signal });
    if (!res.ok) throw new Error(`Seasonal forecast service returned ${res.status}`);
    const body = await res.json();
    if (body.error) throw new Error(body.reason || 'Seasonal forecast error');
    return body;
  } finally {
    clearTimeout(timer);
  }
}

/** ECMWF releases SEAS5 on the 5th; the run in use is this month's after the 5th, else last month's. */
export function latestRunDate(now = new Date()) {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 5));
  if (now.getUTCDate() < 6) d.setUTCMonth(d.getUTCMonth() - 1);
  const next = new Date(d);
  next.setUTCMonth(next.getUTCMonth() + 1);
  return { issued: d.toISOString().slice(0, 10), nextUpdate: next.toISOString().slice(0, 10) };
}

/**
 * Per-month forecast for a point.
 * @returns { months: [{ ym:'2027-03', month:3, mean, normal, runs:number[] }], ...meta }
 */
export async function getSeasonalForecast(latitude, longitude) {
  const key = `seas5:${latitude.toFixed(2)},${longitude.toFixed(2)}`;
  const hit = memo.get(key);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.value;
  const file = path.join(DISK_DIR, key.replace(/[^a-zA-Z0-9.-]/g, '_') + '.json');
  try {
    const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (Date.now() - saved.at < TTL_MS) {
      memo.set(key, saved);
      return saved.value;
    }
  } catch { /* no cache yet */ }

  const q = `${URL_BASE}?latitude=${latitude}&longitude=${longitude}`;
  const [monthly, daily] = await Promise.all([
    getJson(`${q}&monthly=precipitation_mean,precipitation_anomaly`),
    getJson(`${q}&daily=precipitation_sum&forecast_days=215`),
  ]);
  const runKeys = Object.keys(daily.daily ?? {}).filter((k) => k.startsWith('precipitation_sum'));
  const days = daily.daily?.time ?? [];
  if (!runKeys.length || !days.length) throw new Error('Seasonal forecast returned no data');

  const months = [];
  (monthly.monthly?.time ?? []).forEach((t, i) => {
    const ym = t.slice(0, 7);
    const [y, m] = ym.split('-').map(Number);
    const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const idx = days.map((d, j) => (d.startsWith(ym) ? j : -1)).filter((j) => j >= 0);
    if (idx.length < daysInMonth) return; // partial month at either end of the horizon
    const mean = monthly.monthly.precipitation_mean?.[i];
    const anomaly = monthly.monthly.precipitation_anomaly?.[i];
    if (mean == null || anomaly == null) return;
    months.push({
      ym,
      month: m,
      mean: round1(mean),
      normal: round1(Math.max(0, mean - anomaly)),
      runs: runKeys.map((k) => round1(idx.reduce((a, j) => a + (daily.daily[k][j] ?? 0), 0))),
    });
  });
  if (!months.length) throw new Error('Seasonal forecast has no complete months');

  const value = {
    months,
    runCount: runKeys.length,
    source: 'ECMWF SEAS5 seasonal forecast (via Open-Meteo)',
    sourceType: 'model',
    ...latestRunDate(),
  };
  const entry = { at: Date.now(), value };
  memo.set(key, entry);
  try {
    fs.mkdirSync(DISK_DIR, { recursive: true });
    fs.writeFileSync(file, JSON.stringify(entry));
  } catch { /* cache is best-effort */ }
  return value;
}

/**
 * Summarise the forecast over a set of calendar months (1–12).
 * @returns null when none of the months is covered; otherwise
 *   { pct, agreeLess, agreeMore, lean:'dry'|'wet'|null, strength:'likely'|'possible'|null,
 *     months:[covered month numbers], normalMm, expectedMm, decisive:boolean }
 */
export function summarise(forecast, wanted) {
  const set = new Set(wanted);
  const ms = forecast.months.filter((m) => set.has(m.month));
  if (!ms.length) return null;
  const normal = ms.reduce((a, m) => a + m.normal, 0);
  const expected = ms.reduce((a, m) => a + m.mean, 0);
  const totals = ms[0].runs.map((_, r) => ms.reduce((a, m) => a + m.runs[r], 0));
  const base = {
    months: ms.map((m) => m.month),
    normalMm: Math.round(normal),
    expectedMm: Math.round(expected),
  };
  if (normal < FORECAST_RULES.minNormalRainMm) {
    return { ...base, pct: null, agreeLess: null, agreeMore: null, lean: null, strength: null, decisive: false };
  }
  const pct = Math.round((expected / normal) * 100);
  const agreeLess = round2(totals.filter((x) => x < normal).length / totals.length);
  const agreeMore = round2(totals.filter((x) => x > normal).length / totals.length);
  return { ...base, ...classify(pct, agreeLess, agreeMore), decisive: true };
}

/** Shared by the model forecast and the official (IMD) outlooks entered by an admin. */
export function classify(pct, agreeLess, agreeMore) {
  const R = FORECAST_RULES;
  let lean = null;
  if (pct <= 100 - R.leanPct && agreeLess >= R.agreement) lean = 'dry';
  else if (pct >= 100 + R.leanPct && agreeMore >= R.agreement) lean = 'wet';
  const agree = lean === 'dry' ? agreeLess : agreeMore;
  const strength = !lean ? null
    : Math.abs(pct - 100) >= R.strongPct && agree >= R.strongAgreement ? 'likely' : 'possible';
  return { pct, agreeLess, agreeMore, lean, strength };
}

function round1(v) { return Math.round(v * 10) / 10; }
function round2(v) { return Math.round(v * 100) / 100; }
