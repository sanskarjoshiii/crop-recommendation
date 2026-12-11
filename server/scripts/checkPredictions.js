/**
 * Real-world accuracy check: 17 Indian locations, each with the crops that are actually
 * grown there (district agriculture plans / ICAR zone guides). Uses no soil test
 * (medium N-P-K, typical pH of the soil type) so the result is driven by location alone.
 *
 *   npm run check:predict
 */
import { initModel } from '../src/ml/model.js';
import { getClimatology } from '../src/services/weather.js';
import { rankCrops, compareOutlook } from '../src/ml/suitability.js';
import { rankForSeason, groupForFarmer } from '../src/ml/seasonOutlook.js';
import { summarise, c3sForecast } from '../src/services/seasonalForecast.js';
import { normaliseSoil } from '../src/services/soilScale.js';
import { TYPICAL_PH } from '../src/data/cropRequirements.js';
import { maharashtraRegion, REGIONS } from '../src/data/maharashtra.js';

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
  ['Nashik, Maharashtra',    20.00, 73.79, 'black',    true,  ['grapes', 'pomegranate', 'onion', 'sugarcane', 'maize', 'chickpea', 'cotton']],
  ['Indore, Madhya Pradesh', 22.72, 75.86, 'black',    false, ['soybean', 'wheat', 'chickpea', 'blackgram', 'maize', 'pigeonpeas']],
  ['Hooghly, West Bengal',   22.90, 88.40, 'alluvial', false, ['jute', 'rice']],
  ['Latur, Maharashtra',     18.40, 76.56, 'black',    false, ['soybean', 'pigeonpeas', 'jowar', 'chickpea']],
  ['Solapur, Maharashtra',   17.68, 75.91, 'black',    false, ['jowar', 'pigeonpeas', 'bajra', 'pomegranate']],
  ['Kolhapur, Maharashtra',  16.70, 74.24, 'black',    true,  ['sugarcane', 'rice', 'soybean', 'groundnut']],
  ['Lucknow, Uttar Pradesh', 26.85, 80.95, 'alluvial', true,  ['rice', 'lentil', 'chickpea', 'mango', 'maize']],
];

initModel({ verbose: false });
console.log('\n  Real-world check — top 3 vs crops actually grown there\n');

let pass = 0;
const climates = {};
for (const [name, lat, lon, soilType, irrigated, expected] of CASES) {
  const climate = await getClimatology(lat, lon);
  // As the app does: Maharashtra farms get their region (nearest district HQ here).
  const region = maharashtraRegion({ state: name.split(', ')[1], latitude: lat, longitude: lon });
  climates[name] = { climate, soilType, region };
  const { soil } = normaliseSoil({});
  soil.ph = TYPICAL_PH[soilType];
  const ranked = rankCrops({ climate, soil, irrigated, soilType, elevation: climate.elevation, region });
  const top3 = ranked.slice(0, 3).map((r) => r.crop);
  const ok = top3.some((c) => expected.includes(c));
  if (ok) pass++;
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${name.padEnd(24)} ${irrigated ? 'irrigated' : 'rainfed  '}  ${region ? `[${region.name}] ` : ''}` +
    ranked.slice(0, 5).map((r) => `${r.crop} ${r.match}%`).join(', '));
  if (!ok) console.log(`        expected one of: ${expected.join(', ')}`);
}
console.log(`\n  ${pass}/${CASES.length} locations match real cropping patterns\n`);

// ---------------------------------------------------------------------------------------
// Seasonal rainfall outlook (% of normal) and water-source reliability.
// ---------------------------------------------------------------------------------------
console.log('  Rainfall outlook checks\n');
let oPass = 0;
let oTotal = 0;
function check(label, ok, detail = '') {
  oTotal++;
  if (ok) oPass++;
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? ` — ${detail}` : ''}`);
}
const ctxFor = (name, irrigation, rainfallOutlook) => {
  const { climate, soilType, region } = climates[name];
  const { soil } = normaliseSoil({});
  soil.ph = TYPICAL_PH[soilType];
  const ctx = { climate, soil, irrigated: irrigation !== 'rainfed', irrigation, soilType, elevation: climate.elevation, region };
  return rainfallOutlook == null ? ctx : { ...ctx, rainfallOutlook };
};

// 1. Outlook 100 is a no-op: every crop, factor and note identical to omitting it.
let identical = 0;
let scenarios = 0;
for (const name of Object.keys(climates)) {
  for (const irrigation of ['rainfed', 'canal', 'borewell', 'drip', 'sprinkler', 'other']) {
    scenarios++;
    if (JSON.stringify(rankCrops(ctxFor(name, irrigation))) === JSON.stringify(rankCrops(ctxFor(name, irrigation, 100)))) identical++;
  }
}
check('outlook 100 gives identical results to no outlook', identical === scenarios, `${identical}/${scenarios} location × water-source scenarios`);

// 2. Explanation stays exact in a deficit year: contributions still multiply back to the match.
let exact = 0;
let crops = 0;
for (const name of Object.keys(climates)) {
  for (const r of rankCrops(ctxFor(name, 'borewell', 70))) {
    crops++;
    const sum = r.factors.reduce((a, f) => a + f.contribution, 0);
    if (r.explanation.exact && Math.abs(Math.exp(sum) * 100 - r.match) < 0.06) exact++;
  }
}
check('factor contributions sum exactly at outlook 70', exact === crops, `${exact}/${crops} crop scores`);

// 3. Rain-fed farm, 70% outlook: water-hungry rice drops, drought-tolerant pigeon pea holds.
const find = (cmp, crop) => cmp.crops.find((c) => c.crop === crop) ?? null;
const full = (name, irrigation, outlook) => compareOutlook(ctxFor(name, irrigation, outlook), { top: 99 });
// Crops that move above pigeon pea in the dry year. A drought-hardy crop may only be passed by
// crops the dry year did not hurt either (their match held or rose), never by a crop that fell.
const passedBy = (cmp, crop) => {
  const me = find(cmp, crop);
  return cmp.crops.filter((c) => c.normal.rank > me.normal.rank && c.outlook.rank < me.outlook.rank);
};
const onlyHardyPass = (cmp, crop) => passedBy(cmp, crop).every((c) => c.matchChange >= 0);
const indore = full('Indore, Madhya Pradesh', 'rainfed', 70);
const iRice = find(indore, 'rice');
const iPigeon = find(indore, 'pigeonpeas');
check('Indore rain-fed @70%: rice drops in rank', iRice.outlook.rank > iRice.normal.rank,
  `#${iRice.normal.rank} → #${iRice.outlook.rank}, ${iRice.normal.match}% → ${iRice.outlook.match}%`);
check('Indore rain-fed @70%: pigeon pea holds its match and is passed only by crops the drought did not hurt',
  iPigeon.matchChange >= 0 && onlyHardyPass(indore, 'pigeonpeas'),
  `#${iPigeon.normal.rank} → #${iPigeon.outlook.rank}, ${iPigeon.normal.match}% → ${iPigeon.outlook.match}%` +
  (passedBy(indore, 'pigeonpeas').length ? `; passed by ${passedBy(indore, 'pigeonpeas').map((c) => c.crop).join(', ')}` : ''));

// Same pattern across the rain-fed dryland districts. Pigeon pea's own MATCH must not fall;
// its rank may slip only where another dryland crop (e.g. cotton, rabi jowar) gains even more.
for (const name of ['Nagpur, Maharashtra', 'Baramati, Maharashtra', 'Lucknow, Uttar Pradesh']) {
  const cmp = full(name, 'rainfed', 70);
  const rice = find(cmp, 'rice');
  const pp = find(cmp, 'pigeonpeas');
  check(`${name.split(',')[0]} rain-fed @70%: rice drops, pigeon pea holds and is passed only by hardy crops`,
    rice.outlook.rank > rice.normal.rank && rice.matchChange < 0 && pp.matchChange >= 0 && onlyHardyPass(cmp, 'pigeonpeas'),
    `rice #${rice.normal.rank}→#${rice.outlook.rank}; pigeon pea #${pp.normal.rank}→#${pp.outlook.rank} (${pp.normal.match}%→${pp.outlook.match}%)`);
}

// 4. Water-source reliability: in a deficit year a borewell keeps more of its credit than a
//    farm pond, which keeps more than rain-fed — and none beats a normal year.
const riceAt = (irrigation, outlook) => rankCrops(ctxFor('Nagpur, Maharashtra', irrigation, outlook)).find((r) => r.crop === 'rice');
const nRain = riceAt('rainfed', 70).match;
const nPond = riceAt('farmpond', 70).match;
const nBore = riceAt('borewell', 70).match;
const nNormal = riceAt('borewell', 100).match;
check('Nagpur rice @70%: rain-fed < farm pond < borewell < borewell in a normal year',
  nRain < nPond && nPond < nBore && nBore < nNormal, `${nRain}% < ${nPond}% < ${nBore}% < ${nNormal}%`);

// 5. Season forecast (synthetic, so the checks don't depend on this month's live forecast).
console.log('\n  Season forecast checks\n');
const fakeForecast = (pct, agree, months = [6, 7, 8, 9, 10], normalPerMonth = 150) => ({
  source: 'test', sourceType: 'model', issued: '2027-05-05', nextUpdate: '2027-06-05', runCount: 50,
  months: months.map((month) => {
    const normal = normalPerMonth;
    const mean = (normal * pct) / 100;
    // `agree` share of runs on the forecast's side of normal, the rest on the other side.
    const side = pct < 100 ? -1 : 1;
    const runs = Array.from({ length: 50 }, (_, i) => normal + side * (i < agree * 50 ? 1 : -1) * 0.2 * normal);
    return { ym: `2027-${String(month).padStart(2, '0')}`, month, mean, normal, runs };
  }),
});
const sNorm = summarise(fakeForecast(80, 0.9), [6, 7, 8, 9]);
check('forecast 80% with 90% agreement reads as likely less rain', sNorm.lean === 'dry' && sNorm.strength === 'likely', `${sNorm.pct}%, ${sNorm.agreeLess * 100}% agree`);
const sWeak = summarise(fakeForecast(85, 0.5), [6, 7, 8, 9]);
check('forecast with only 50% agreement changes nothing', sWeak.lean === null);
const sDry = summarise(fakeForecast(60, 1, [1, 2, 3], 10), [1, 2, 3]);
check('dry-season months (under 100 mm normal) are not decisive', sDry.decisive === false);

const nagpur = ctxFor('Nagpur, Maharashtra', 'rainfed');
const plain = rankForSeason(nagpur, { season: 'kharif' });
const reference = rankCrops(nagpur, { season: 'kharif' });
check('no forecast: ranking identical to normal-year ranking',
  JSON.stringify(plain.ranked.map((r) => [r.crop, r.match])) === JSON.stringify(reference.map((r) => [r.crop, r.match])));
const dryYear = rankForSeason(nagpur, { season: 'kharif', forecast: fakeForecast(75, 0.9) });
const dRice = dryYear.ranked.find((r) => r.crop === 'rice');
const pRice = plain.ranked.find((r) => r.crop === 'rice');
check('clear dry forecast lowers rice and says why', dRice.basis.status === 'applied' && dRice.match < pRice.match && dryYear.outlook.status === 'applied',
  `${pRice.match}% → ${dRice.match}%, card: ${dryYear.outlook.lean}/${dryYear.outlook.strength}`);
check('forecast-adjusted scores still explain exactly',
  dryYear.ranked.every((r) => Math.abs(Math.exp(r.factors.reduce((a, f) => a + f.contribution, 0)) * 100 - r.match) < 0.06));
check('every crop gets a plan B only when it can fail in a dry year',
  dryYear.ranked.every((r) => !r.planB || ['needsRain', 'risky'].includes(r.advice)));
const RISKY_ADVICE = ['risky', 'needsRain', 'heavyRainRisk'];
const g = groupForFarmer(dryYear.ranked, dryYear.normalRanked, { local: REGIONS.eastVidarbha.major });
check('dry year, Nagpur: best 3 and also-good are all safe', g.best.length === 3 && [...g.best, ...g.backups].every((r) => !RISKY_ADVICE.includes(r.advice) && r.match >= 55),
  `best ${g.best.map((r) => r.crop).join(', ')}; also ${g.backups.map((r) => r.crop).join(', ')}`);
check('dry year, Nagpur: rice (a main local crop) is listed as risky with the forecast reason',
  g.risky.some((r) => r.crop === 'rice' && ['forecast', 'dry', 'fit'].includes(r.reason.kind)),
  g.risky.map((r) => `${r.crop} (${r.reason.kind})`).join(', '));
const weakYear = rankForSeason(nagpur, { season: 'kharif', forecast: fakeForecast(85, 0.5) });
check('uncertain forecast leaves advice unchanged', JSON.stringify(weakYear.ranked.map((r) => r.match)) === JSON.stringify(plain.ranked.map((r) => r.match)), `card: ${weakYear.outlook.status}`);

// ---------------------------------------------------------------------------------------
// Copernicus C3S file (written by forecast/fetch_c3s.py): anomaly + the farm's ERA5 normal.
console.log('\n  C3S forecast reader checks\n');
const nagClimate = climates['Nagpur, Maharashtra'].climate;
const c3sData = {
  source: 'Copernicus C3S multi-system seasonal forecast', issued: '2027-06-13', nextUpdate: '2027-07-13',
  systems: [{ centre: 'ecmwf', system: '51', members: 3 }, { centre: 'meteo_france', system: '9', members: 3 }],
  grid: { lat0: 38, lon0: 68, dlat: -1, dlon: 1, nlat: 33, nlon: 31 },
  months: [5, 6, 7, 8, 9, 10].map((m) => ({ ym: `2027-${String(m).padStart(2, '0')}`, month: m })),
  cells: Array.from({ length: 33 }, () => Array(31).fill(null)),
};
// Nagpur (21.15 N, 79.09 E) -> row 17, col 11. Every run 35% below normal, except one.
c3sData.cells[17][11] = c3sData.months.map((m) => {
  const n = nagClimate.months[m.month - 1].rain;
  return [-0.35, -0.3, -0.4, -0.35, -0.3, 0.05].map((k) => Math.round(n * k));
});
const june = new Date('2027-06-20T00:00:00Z');
const fc = c3sForecast(21.15, 79.09, nagClimate, june, c3sData);
check('C3S: runs are the farm normal plus each anomaly; past months dropped',
  fc && fc.months[0].ym === '2027-06' && fc.months.every((m) => m.normal === Math.round(nagClimate.months[m.month - 1].rain * 10) / 10)
  && fc.runCount === 6 && fc.models === 2,
  fc ? `${fc.months.length} months from ${fc.months[0].ym}, ${fc.runCount} runs, ${fc.models} systems` : 'none');
const fcSum = fc && summarise(fc, [6, 7, 8, 9]);
check('C3S: a clear dry signal reads as likely less rain', fcSum?.lean === 'dry' && fcSum.strength === 'likely',
  fcSum ? `${fcSum.pct}% of normal, ${Math.round(fcSum.agreeLess * 100)}% of runs drier` : '');
check('C3S: stale file, sea cell or off-grid point is not used',
  c3sForecast(21.15, 79.09, nagClimate, new Date('2027-09-01T00:00:00Z'), c3sData) === null
  && c3sForecast(20.15, 79.09, nagClimate, june, c3sData) === null && c3sForecast(51.5, 0, nagClimate, june, c3sData) === null);
check('C3S: plugs into the season ranking (models named on the card)',
  rankForSeason(nagpur, { season: 'kharif', forecast: fc }).outlook.models === 2);

// ---------------------------------------------------------------------------------------
// Maharashtra region (local-practice factor).
console.log('\n  Maharashtra region checks\n');
const reg = (p) => maharashtraRegion(p)?.key ?? null;
check('district name places the farm — Latur, Dharashiv, Ahilyanagar, Gondia',
  reg({ state: 'Maharashtra', district: 'Latur' }) === 'marathwada' && reg({ state: 'Maharashtra', district: 'Dharashiv' }) === 'marathwada'
  && reg({ state: 'Maharashtra', district: 'Ahilyanagar District' }) === 'north' && reg({ state: 'Maharashtra', district: 'Gondia' }) === 'eastVidarbha');
check('unknown district falls back to the nearest headquarters',
  reg({ state: 'Maharashtra', district: 'Baramati', latitude: 18.15, longitude: 74.58 }) === 'western');
check('other states get no region', reg({ state: 'Karnataka', latitude: 15.85, longitude: 74.50 }) === null
  && reg({ state: 'Madhya Pradesh', district: 'Indore', latitude: 22.72, longitude: 75.86 }) === null);
check('no state: placed only near a Maharashtra headquarters',
  reg({ latitude: 19.15, longitude: 77.31 }) === 'marathwada' && reg({ latitude: 15.36, longitude: 75.12 }) === null);
const indoreCtx = ctxFor('Indore, Madhya Pradesh', 'rainfed');
check('no local factor outside Maharashtra', rankCrops(indoreCtx).every((r) => !r.factors.some((f) => f.key === 'local')));
const latur = rankCrops(ctxFor('Latur, Maharashtra', 'rainfed'));
check('local factor stays inside the exact log-sum',
  latur.every((r) => r.factors.some((f) => f.key === 'local') && Math.abs(Math.exp(r.factors.reduce((x, f) => x + f.contribution, 0)) * 100 - r.match) < 0.06));
const top5 = (name, irr) => rankCrops(ctxFor(name, irr)).slice(0, 5).map((r) => r.crop);
check('Kolhapur (irrigated): sugarcane in the top 2', top5('Kolhapur, Maharashtra', 'borewell').slice(0, 2).includes('sugarcane'), top5('Kolhapur, Maharashtra', 'borewell').join(', '));
check('Latur (rain-fed): soybean in the top 3', top5('Latur, Maharashtra', 'rainfed').slice(0, 3).includes('soybean'), top5('Latur, Maharashtra', 'rainfed').join(', '));
check('Ratnagiri (rain-fed): rice and a Konkan orchard crop in the top 3',
  top5('Ratnagiri, Maharashtra', 'rainfed').slice(0, 3).includes('rice') && top5('Ratnagiri, Maharashtra', 'rainfed').slice(0, 3).some((c) => ['mango', 'cashew', 'coconut'].includes(c)),
  top5('Ratnagiri, Maharashtra', 'rainfed').join(', '));
check('Nagpur (rain-fed): no rabi jowar in the top 3 (not a Vidarbha crop)', !top5('Nagpur, Maharashtra', 'rainfed').slice(0, 3).includes('jowar'), top5('Nagpur, Maharashtra', 'rainfed').join(', '));

console.log(`\n  ${oPass}/${oTotal} rainfall outlook, forecast and region checks passed\n`);
process.exit(pass === CASES.length && oPass === oTotal ? 0 : 1);
