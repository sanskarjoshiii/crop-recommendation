/**
 * Verifies decision D5: that the season aggregates derived from ERA5 land inside the
 * model's training distribution. If a derived value falls outside the observed range,
 * the model is being asked to extrapolate and the prediction cannot be trusted.
 *
 * Run: npm run check:weather
 */
import { getSeasonalConditions, searchPlaces } from '../src/services/weather.js';
import { loadDataset, featureRanges } from '../src/ml/dataset.js';

const ranges = featureRanges(loadDataset());

console.log('\n  Weather derivation check — ERA5 season aggregates vs training ranges\n');
for (const f of ['temperature', 'humidity', 'rainfall']) {
  console.log(`  ${f.padEnd(12)} training range: ${ranges[f].min.toFixed(1)} … ${ranges[f].max.toFixed(1)}`);
}
console.log();

// Deliberately spread across very different Indian agro-climatic zones.
const places = ['Baramati', 'Ludhiana', 'Thrissur', 'Jaisalmer', 'Guwahati'];
let outside = 0;

for (const q of places) {
  try {
    const [p] = await searchPlaces(q, 1);
    if (!p) { console.log(`  ${q}: not found`); continue; }
    const s = await getSeasonalConditions(p.latitude, p.longitude);

    const flag = (f, v) => {
      const ok = v >= ranges[f].min && v <= ranges[f].max;
      if (!ok) outside++;
      return ok ? ' ' : '!';
    };

    console.log(
      `  ${q.padEnd(10)} ${(p.state + '/' + p.district).padEnd(26)}` +
      ` T=${String(s.temperature).padStart(6)}${flag('temperature', s.temperature)}` +
      ` H=${String(s.humidity).padStart(6)}${flag('humidity', s.humidity)}` +
      ` R=${String(s.rainfall).padStart(8)}${flag('rainfall', s.rainfall)}`
    );
  } catch (e) {
    console.log(`  ${q}: ${e.message}`);
  }
}

console.log(outside === 0
  ? '\n  All derived values fall inside the training distribution.\n'
  : `\n  ${outside} value(s) outside training range — flagged with "!" above.\n`);
