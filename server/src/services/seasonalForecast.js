/**
 * Seasonal rainfall forecast.
 *
 * 1. Copernicus C3S multi-system forecast, when the monthly job (forecast/fetch_c3s.py,
 *    `npm run forecast`) has written .cache/c3s-forecast.json. It holds each ensemble
 *    member's monthly rain ANOMALY against its own system's hindcast climate; we add the
 *    farm's ERA5 normal, so  run = normal + anomaly  and every system counts equally.
 * 2. Otherwise ECMWF SEAS5 via Open-Meteo (free, no API key), described below.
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
export const C3S_FILE = path.join(DISK_DIR, 'c3s-forecast.json');
const C3S_MAX_AGE_DAYS = 45; // a run older than this (job not run for a month) is not used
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

let c3s = { mtime: 0, data: null };

/** The C3S file, re-read only when the monthly job has replaced it. */
function loadC3S() {
  try {
    const { mtimeMs } = fs.statSync(C3S_FILE);
    if (mtimeMs !== c3s.mtime) c3s = { mtime: mtimeMs, data: JSON.parse(fs.readFileSync(C3S_FILE, 'utf8')) };
  } catch {
    c3s = { mtime: 0, data: null };
  }
  return c3s.data;
}

/**
 * C3S forecast for a point, on the farm's own ERA5 normals (climate.months[].rain).
 * Null when there is no file, it is stale, the point is off the grid or at sea.
 */
export function c3sForecast(latitude, longitude, climate, now = new Date(), data = loadC3S()) {
  if (!data || !climate?.months) return null;
  const ageDays = (now - new Date(data.issued)) / 86400000;
  if (!(ageDays <= C3S_MAX_AGE_DAYS)) return null;
  const g = data.grid;
  const i = Math.round((latitude - g.lat0) / g.dlat);
  const j = Math.round((longitude - g.lon0) / g.dlon);
  const cell = data.cells?.[i]?.[j];
  if (!cell) return null;

  const thisYm = now.toISOString().slice(0, 7);
  const months = [];
  data.months.forEach((m, k) => {
    if (m.ym < thisYm || !cell[k]) return; // months already over
    const normal = climate.months[m.month - 1].rain;
    const runs = cell[k].map((a) => round1(Math.max(0, normal + a)));
    const mean = runs.reduce((a, b) => a + b, 0) / runs.length;
    months.push({ ym: m.ym, month: m.month, mean: round1(mean), normal: round1(normal), runs });
  });
  if (!months.length) return null;
  return {
    months,
    runCount: months[0].runs.length,
    models: data.systems.length,
    source: `${data.source} (${data.systems.map((x) => x.centre.toUpperCase().replace('_', '-')).join(', ')})`,
    issued: data.issued,
    nextUpdate: data.nextUpdate,
  };
}

/**
 * Per-month forecast for a point: C3S when the monthly job has run, else SEAS5 via Open-Meteo.
 * @param climate  the farm's ERA5 normals (needed for C3S; without it, Open-Meteo is used)
 * @returns { months: [{ ym:'2027-03', month:3, mean, normal, runs:number[] }], ...meta }
 */
export async function getSeasonalForecast(latitude, longitude, climate = null) {
  const fromC3S = c3sForecast(latitude, longitude, climate);
  if (fromC3S) return fromC3S;
  return openMeteoForecast(latitude, longitude);
}

async function openMeteoForecast(latitude, longitude) {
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

/** Lean and strength from % of normal and how many runs agree. */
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
