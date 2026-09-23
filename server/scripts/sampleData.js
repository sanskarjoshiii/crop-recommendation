/**
 * Verified test cases for demonstrations.
 *
 * Each case pairs a real Indian location with soil values taken from the target crop's own
 * learned distribution, so the soil and the location's real ERA5 climate agree. Every case
 * is then run through the actual model and reported with what it really returns — nothing
 * here is assumed.
 *
 * Run: npm run samples
 */
import { getSeasonalConditions, searchPlaces } from '../src/services/weather.js';
import { loadDataset, FEATURES } from '../src/ml/dataset.js';
import { GaussianNB } from '../src/ml/gaussianNB.js';
import { metaFor } from '../src/data/cropMeta.js';

const model = new GaussianNB().fit(loadDataset());
const IDX = Object.fromEntries(FEATURES.map((f, i) => [f, i]));

/** [place, target crop, what the case is for] */
const CASES = [
  ['Guwahati', 'rice', 'Classic case — Assam is rice country'],
  ['Nashik', 'maize', 'Closest climate match in the whole set'],
  ['Ludhiana', 'lentil', 'Punjab rabi pulse'],
  ['Vijayawada', 'blackgram', 'Andhra kharif pulse'],
  ['Bhavnagar', 'pigeonpeas', 'Gujarat tur'],
  ['Baramati', 'mothbeans', 'Semi-arid Deccan'],
  ['Coimbatore', 'banana', 'High-cost crop; also trips the reliability warning'],
];

console.log('\n  Sample test data — verified against the real model and live ERA5 climate\n');

let high = 0;
for (const [q, target, note] of CASES) {
  const [place] = await searchPlaces(q, 1);
  if (!place) {
    console.log(`  ${q}: not found\n`);
    continue;
  }

  const w = await getSeasonalConditions(place.latitude, place.longitude);

  // Soil values taken from the target crop's own requirements, rounded as a soil card would report them.
  const p = model.params.get(target);
  const soil = {
    N: Math.round(p.mean[IDX.N]),
    P: Math.round(p.mean[IDX.P]),
    K: Math.round(p.mean[IDX.K]),
    ph: Math.round(p.mean[IDX.ph] * 10) / 10,
  };

  const x = FEATURES.map((f) => (f in soil ? soil[f] : w[f]));
  const top = model.predictTopK(x, 3);
  const fit = model.assess(x, top[0].crop);
  if (fit.level === 'high') high++;

  const label = metaFor(top[0].crop).label;
  const matched = top[0].crop === target ? '' : `  (returns ${label}, not ${metaFor(target).label})`;

  console.log(`  ${q} — ${[place.district, place.state].filter(Boolean).join(', ')}${matched}`);
  console.log(`    ${note}`);
  console.log(`    Location  : ${place.latitude}, ${place.longitude}`);
  console.log(`    Climate   : ${w.temperature}°C · ${w.humidity}% RH · ${w.rainfall} mm/month`);
  console.log(`    SOIL INPUT: N=${soil.N}  P=${soil.P}  K=${soil.K}  pH=${soil.ph}`);
  console.log(`    Result    : ${label} ${(top[0].probability * 100).toFixed(2)}% · ${fit.level} confidence · worst ${fit.maxAbsZ} SD`);
  console.log(`    Then      : ${metaFor(top[0].crop).durationDays} days · ₹${metaFor(top[0].crop).costPerAcre.toLocaleString('en-IN')}/acre`);
  console.log(`    Runners-up: ${top.slice(1).map((t) => `${metaFor(t.crop).label} ${(t.probability * 100).toFixed(2)}%`).join(', ')}`);
  console.log();
}

console.log(`  ${high}/${CASES.length} cases return a high-confidence match.\n`);
