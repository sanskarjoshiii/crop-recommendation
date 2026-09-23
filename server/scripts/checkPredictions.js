/**
 * Agronomic sanity check.
 *
 * Holds soil parameters IDENTICAL across five very different agro-climatic zones, so any
 * difference in the recommendation is caused by climate alone. The predicted crops should
 * match what each region actually grows — this is the end-to-end validation that the
 * weather derivation (decision D5) is feeding the model sensible values.
 *
 * Run: npm run check:predict
 */
import { getSeasonalConditions, searchPlaces } from '../src/services/weather.js';
import { loadDataset } from '../src/ml/dataset.js';
import { GaussianNB } from '../src/ml/gaussianNB.js';

const model = new GaussianNB().fit(loadDataset());

// One fixed, unremarkable soil profile used for every location.
const soil = { N: 90, P: 42, K: 43, ph: 6.5 };

const places = [
  ['Thrissur', 'Kerala — wet coastal'],
  ['Guwahati', 'Assam — wet subtropical'],
  ['Baramati', 'Maharashtra — semi-arid Deccan'],
  ['Ludhiana', 'Punjab — subhumid plains'],
  ['Jaisalmer', 'Rajasthan — arid desert'],
];

console.log('\n  Agronomic sanity check — identical soil, climate varies\n');
console.log(`  Soil held constant: N=${soil.N} P=${soil.P} K=${soil.K} pH=${soil.ph}\n`);

for (const [q, desc] of places) {
  const [p] = await searchPlaces(q, 1);
  const w = await getSeasonalConditions(p.latitude, p.longitude);

  const x = [soil.N, soil.P, soil.K, w.temperature, w.humidity, soil.ph, w.rainfall];
  const top = model.predictTopK(x, 3);

  const fit = model.assess(x, top[0].crop);

  console.log(`  ${q} — ${desc}`);
  console.log(`    climate: ${w.temperature}°C, ${w.humidity}% RH, ${w.rainfall} mm/month`);
  console.log(`    top 3  : ${top.map((t) => `${t.crop} (${(t.probability * 100).toFixed(1)}%)`).join(', ')}`);
  console.log(`    fit    : ${fit.level.toUpperCase()} (max deviation ${fit.maxAbsZ} SD)`);
  if (fit.level !== 'high') console.log(`             ${fit.message}`);
  console.log();
}
