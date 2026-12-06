/**
 * Real-world accuracy check: 14 Indian locations, each with the crops that are actually
 * grown there (district agriculture plans / ICAR zone guides). Uses no soil test
 * (medium N-P-K, typical pH of the soil type) so the result is driven by location alone.
 *
 *   npm run check:predict
 */
import { initModel } from '../src/ml/model.js';
import { getClimatology } from '../src/services/weather.js';
import { rankCrops } from '../src/ml/suitability.js';
import { normaliseSoil } from '../src/services/soilScale.js';
import { TYPICAL_PH } from '../src/data/cropRequirements.js';

const CASES = [
  ['Guwahati, Assam',        26.18, 91.75, 'alluvial', false, ['rice', 'jute']],
  ['Thrissur, Kerala',       10.52, 76.21, 'laterite', false, ['coconut', 'rice', 'banana']],
  ['Ludhiana, Punjab',       30.90, 75.85, 'alluvial', true,  ['rice', 'maize', 'cotton', 'chickpea', 'lentil']],
  ['Jaisalmer, Rajasthan',   26.91, 70.91, 'sandy',    false, ['mothbeans', 'mungbean']],
  ['Baramati, Maharashtra',  18.15, 74.58, 'black',    false, ['pigeonpeas', 'pomegranate', 'mothbeans', 'chickpea', 'grapes', 'cotton']],
  ['Nagpur, Maharashtra',    21.15, 79.09, 'black',    false, ['cotton', 'orange', 'pigeonpeas', 'chickpea']],
  ['Shimla, Himachal',       31.10, 77.17, 'loamy',    false, ['apple']],
  ['Chikmagalur, Karnataka', 13.32, 75.77, 'laterite', false, ['coffee']],
  ['Ratnagiri, Maharashtra', 16.99, 73.30, 'laterite', false, ['mango', 'coconut', 'rice']],
  ['Jalgaon, Maharashtra',   21.00, 75.56, 'black',    true,  ['banana', 'cotton']],
  ['Nashik, Maharashtra',    20.00, 73.79, 'black',    true,  ['grapes', 'pomegranate', 'maize', 'chickpea', 'cotton']],
  ['Indore, Madhya Pradesh', 22.72, 75.86, 'black',    false, ['chickpea', 'blackgram', 'maize', 'pigeonpeas']],
  ['Hooghly, West Bengal',   22.90, 88.40, 'alluvial', false, ['jute', 'rice']],
  ['Lucknow, Uttar Pradesh', 26.85, 80.95, 'alluvial', true,  ['rice', 'lentil', 'chickpea', 'mango', 'maize']],
];

initModel({ verbose: false });
console.log('\n  Real-world check — top 3 vs crops actually grown there\n');

let pass = 0;
for (const [name, lat, lon, soilType, irrigated, expected] of CASES) {
  const climate = await getClimatology(lat, lon);
  const { soil } = normaliseSoil({});
  soil.ph = TYPICAL_PH[soilType];
  const ranked = rankCrops({ climate, soil, irrigated, soilType, elevation: climate.elevation });
  const top3 = ranked.slice(0, 3).map((r) => r.crop);
  const ok = top3.some((c) => expected.includes(c));
  if (ok) pass++;
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${name.padEnd(24)} ${irrigated ? 'irrigated' : 'rainfed  '}  ` +
    ranked.slice(0, 5).map((r) => `${r.crop} ${r.match}%`).join(', '));
  if (!ok) console.log(`        expected one of: ${expected.join(', ')}`);
}
console.log(`\n  ${pass}/${CASES.length} locations match real cropping patterns\n`);
process.exit(pass === CASES.length ? 0 : 1);
