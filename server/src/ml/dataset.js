import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/** Feature order is fixed everywhere in the system — model, API and UI all rely on it. */
export const FEATURES = ['N', 'P', 'K', 'temperature', 'humidity', 'ph', 'rainfall'];

export const FEATURE_LABELS = {
  N: 'Nitrogen (N)',
  P: 'Phosphorus (P)',
  K: 'Potassium (K)',
  temperature: 'Temperature',
  humidity: 'Humidity',
  ph: 'Soil pH',
  rainfall: 'Rainfall',
};

/** Plain names for use inside sentences, where "Potassium (K)" reads awkwardly. */
export const FEATURE_SHORT = {
  N: 'nitrogen',
  P: 'phosphorus',
  K: 'potassium',
  temperature: 'temperature',
  humidity: 'humidity',
  ph: 'soil pH',
  rainfall: 'rainfall',
};

export const FEATURE_UNITS = {
  N: 'kg/ha',
  P: 'kg/ha',
  K: 'kg/ha',
  temperature: '°C',
  humidity: '%',
  ph: '',
  rainfall: 'mm/month',
};

/** Which parameters the user supplies vs. which are derived from their location. */
export const SOIL_FEATURES = ['N', 'P', 'K', 'ph'];
export const WEATHER_FEATURES = ['temperature', 'humidity', 'rainfall'];

const CSV_PATH = path.join(__dirname, '..', 'data', 'Crop_recommendation.csv');

/**
 * Loads the training set as { x: number[7], y: cropLabel }.
 * The bundled CSV has no quoted fields, so a plain split is sufficient.
 */
export function loadDataset(csvPath = CSV_PATH) {
  const text = fs.readFileSync(csvPath, 'utf8').trim();
  const lines = text.split(/\r?\n/);
  const header = lines[0].split(',').map((h) => h.trim());

  const idx = FEATURES.map((f) => {
    const i = header.indexOf(f);
    if (i === -1) throw new Error(`Dataset is missing the "${f}" column`);
    return i;
  });
  const labelIdx = header.indexOf('label');
  if (labelIdx === -1) throw new Error('Dataset is missing the "label" column');

  const rows = [];
  for (let i = 1; i < lines.length; i++) {
    const parts = lines[i].split(',');
    if (parts.length < header.length) continue;
    const x = idx.map((j) => Number(parts[j]));
    if (x.some((v) => !Number.isFinite(v))) continue;
    rows.push({ x, y: parts[labelIdx].trim().toLowerCase() });
  }
  return rows;
}

/**
 * Observed min/max per feature. Used to reject input the model has no support for,
 * rather than extrapolating silently outside the training distribution.
 */
export function featureRanges(rows) {
  const ranges = {};
  FEATURES.forEach((f, i) => {
    let min = Infinity;
    let max = -Infinity;
    for (const r of rows) {
      if (r.x[i] < min) min = r.x[i];
      if (r.x[i] > max) max = r.x[i];
    }
    ranges[f] = { min, max };
  });
  return ranges;
}

/** Deterministic PRNG so evaluation runs are reproducible across machines. */
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Stratified split holding out `testFraction` of every class. */
export function stratifiedSplit(rows, testFraction = 0.2, seed = 42) {
  const rand = mulberry32(seed);
  const byClass = new Map();
  for (const r of rows) {
    if (!byClass.has(r.y)) byClass.set(r.y, []);
    byClass.get(r.y).push(r);
  }

  const train = [];
  const test = [];
  for (const group of byClass.values()) {
    const shuffled = group.slice();
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    const nTest = Math.round(shuffled.length * testFraction);
    test.push(...shuffled.slice(0, nTest));
    train.push(...shuffled.slice(nTest));
  }
  return { train, test };
}
