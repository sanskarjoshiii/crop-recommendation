/**
 * Real-world agronomic requirements for the 33 crops, compiled from ICAR crop
 * production guides and FAO ECOCROP ranges for Indian conditions.
 *
 * WHY THIS EXISTS: the Kaggle dataset's temperature / humidity / rainfall columns are
 * synthetic and do not describe where crops really grow (it lists chickpea at 17% humidity,
 * apple at 23 °C, coconut at 95% humidity). A model trained on those columns recommends
 * coffee for Pune. Climate suitability is therefore judged against these documented
 * requirements, evaluated over each crop's OWN growing season at the farm's coordinates.
 * The dataset is still used for what it does reasonably: per-crop soil nutrient profiles.
 *
 *   months    growing-season months (1 = Jan). Perennials use all 12.
 *   temp      [absMin, optMin, optMax, absMax] mean daily temperature over the season, °C
 *   water     [optMin, optMax, excess] rainfall over the season, mm. Above `excess`
 *             the crop suffers waterlogging / disease.
 *   cold      perennials: coldest-month mean °C. {min:[fail, ok]} frost-tender crops,
 *             {max:[ok, fail]} crops that need winter chilling (apple).
 *   dryMonths perennials: dry months (< 40 mm) tolerated without irrigation
 *   rainfedOnly irrigation cannot substitute (jute needs humid air and retting water)
 *   humidity  [min, max] mean relative humidity over the season, % (either may be null)
 *   elevation [absMin, optMin, optMax, absMax] metres, only where it decides suitability
 *   ph        [optMin, optMax]
 *   soils     { good: [...], poor: [...] } profile soil types
 *   rdf       recommended fertiliser dose, kg N - P2O5 - K2O per hectare (per season / year)
 *   season    overrides the season worked out from the months (sugarcane: 'Annual')
 *   npkLike   crops added for Maharashtra are not in the Kaggle dataset, so their soil-test
 *             N-P-K profile is borrowed from the closest dataset crop (e.g. wheat → maize).
 *             Only the soil-test factor uses it; fertiliser doses use the crop's own rdf.
 */

const KHARIF = [6, 7, 8, 9, 10];
const RABI = [11, 12, 1, 2, 3];
const ZAID = [2, 3, 4, 5];
const YEAR = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

export const REQUIREMENTS = {
  rice:        { months: KHARIF,               temp: [15, 22, 32, 38], water: [1100, 2500, 5000], humidity: [60, null], ph: [5.0, 7.5], soils: { good: ['clay', 'alluvial', 'loamy'], poor: ['sandy'] }, rdf: [120, 60, 40] },
  maize:       { months: [6, 7, 8, 9],         temp: [14, 20, 30, 36], water: [450, 900, 1800],  ph: [5.5, 7.5], soils: { good: ['loamy', 'alluvial', 'red', 'black'], poor: [] }, rdf: [120, 60, 40] },
  chickpea:    { months: RABI,                 temp: [10, 15, 24, 30], water: [220, 450, 800],   humidity: [null, 75], ph: [6.0, 8.0], soils: { good: ['black', 'loamy', 'alluvial'], poor: ['laterite'] }, rdf: [20, 40, 20] },
  kidneybeans: { months: [11, 12, 1, 2],       temp: [10, 15, 24, 29], water: [250, 450, 800],   humidity: [null, 80], ph: [5.5, 7.0], soils: { good: ['loamy', 'alluvial', 'red'], poor: ['clay'] }, rdf: [90, 60, 30] },
  pigeonpeas:  { months: [6, 7, 8, 9, 10, 11, 12], temp: [16, 22, 32, 37], water: [500, 1000, 1800], ph: [6.0, 8.0], soils: { good: ['black', 'red', 'loamy'], poor: ['clay'] }, rdf: [25, 50, 25] },
  mothbeans:   { months: [7, 8, 9, 10],        temp: [20, 25, 34, 40], water: [200, 400, 700],   humidity: [null, 78], ph: [6.5, 8.5], soils: { good: ['sandy', 'loamy'], poor: ['clay'] }, rdf: [15, 30, 0] },
  mungbean:    { months: [7, 8, 9],            temp: [18, 25, 33, 38], water: [250, 550, 900],   ph: [6.2, 7.8], soils: { good: ['loamy', 'alluvial', 'red', 'sandy'], poor: ['clay'] }, rdf: [20, 40, 20] },
  blackgram:   { months: [7, 8, 9, 10],        temp: [18, 25, 33, 38], water: [300, 700, 1200],  ph: [6.0, 7.8], soils: { good: ['black', 'loamy', 'clay', 'alluvial'], poor: ['sandy'] }, rdf: [20, 40, 20] },
  lentil:      { months: RABI,                 temp: [8, 13, 22, 28],  water: [200, 400, 700],   humidity: [null, 78], ph: [6.0, 8.0], soils: { good: ['loamy', 'alluvial', 'black'], poor: ['sandy'] }, rdf: [20, 40, 20] },
  cotton:      { months: [6, 7, 8, 9, 10, 11], temp: [17, 22, 32, 37], water: [500, 1000, 1600], ph: [6.5, 8.2], soils: { good: ['black', 'alluvial'], poor: ['sandy', 'laterite'] }, rdf: [120, 60, 60] },
  jute:        { months: [4, 5, 6, 7, 8],      temp: [18, 24, 34, 38], water: [900, 1600, 3000], humidity: [72, null], rainfedOnly: true, ph: [5.5, 7.5], soils: { good: ['alluvial', 'loamy', 'clay'], poor: ['sandy'] }, rdf: [60, 30, 30] },
  watermelon:  { months: ZAID,                 temp: [17, 23, 32, 38], water: [300, 500, 700],   humidity: [null, 75], ph: [6.0, 7.5], soils: { good: ['sandy', 'loamy', 'alluvial'], poor: ['clay'] }, rdf: [100, 50, 50] },
  muskmelon:   { months: ZAID,                 temp: [18, 24, 33, 39], water: [300, 500, 700],   humidity: [null, 75], ph: [6.0, 7.5], soils: { good: ['sandy', 'loamy', 'alluvial'], poor: ['clay'] }, rdf: [100, 50, 50] },

  pomegranate: { months: YEAR, dryMonths: 8, temp: [14, 20, 30, 35], water: [500, 900, 1600],  humidity: [null, 72], cold: { min: [0, 5] },   ph: [6.5, 8.5], soils: { good: ['red', 'black', 'loamy', 'sandy'], poor: ['clay'] }, rdf: [300, 125, 125] },
  banana:      { months: YEAR, dryMonths: 3, temp: [16, 23, 30, 34], water: [1500, 2500, 4000], humidity: [55, null], cold: { min: [8, 14] }, ph: [6.0, 8.0], soils: { good: ['loamy', 'alluvial', 'clay', 'black'], poor: ['sandy'] }, rdf: [330, 100, 990] },
  mango:       { months: YEAR, dryMonths: 8, temp: [18, 23, 30, 34], water: [750, 2000, 3000],  cold: { min: [6, 12] },  ph: [5.5, 7.5], soils: { good: ['alluvial', 'laterite', 'red', 'loamy'], poor: ['clay'] }, rdf: [100, 50, 100] },
  grapes:      { months: YEAR, dryMonths: 4, temp: [13, 18, 28, 33], water: [500, 900, 1500],   humidity: [null, 72], cold: { min: [-2, 5] }, ph: [6.5, 8.0], soils: { good: ['black', 'red', 'loamy'], poor: ['clay'] }, rdf: [300, 150, 300] },
  apple:       { months: YEAR, dryMonths: 6, temp: [3, 7, 15, 20],   water: [900, 1300, 2200],  cold: { max: [7, 13] },  elevation: [900, 1500, 2700, 3200], ph: [5.5, 6.8], soils: { good: ['loamy'], poor: ['clay', 'sandy'] }, rdf: [175, 90, 175] },
  orange:      { months: YEAR, dryMonths: 5, temp: [14, 19, 28, 32], water: [900, 1500, 2500],  cold: { min: [2, 8] },   ph: [5.5, 7.5], soils: { good: ['black', 'loamy', 'alluvial'], poor: ['clay'] }, rdf: [200, 100, 200] },
  papaya:      { months: YEAR, dryMonths: 3, temp: [18, 22, 30, 34], water: [1200, 2000, 3000], cold: { min: [8, 14] },  ph: [6.0, 7.5], soils: { good: ['loamy', 'alluvial', 'red'], poor: ['clay'] }, rdf: [400, 400, 400] },
  coconut:     { months: YEAR, dryMonths: 4, temp: [20, 25, 30, 33], water: [1500, 2500, 4500], humidity: [65, null], cold: { min: [14, 19] }, elevation: [null, 0, 600, 1000], ph: [5.2, 8.0], soils: { good: ['laterite', 'sandy', 'alluvial', 'loamy', 'red'], poor: ['clay'] }, rdf: [90, 55, 210] },
  // Crops major in Maharashtra that the Kaggle dataset lacks. Requirements from ICAR / MPKV
  // and VNMKV package-of-practice ranges; rdf from the Maharashtra recommendations.
  soybean:     { months: [6, 7, 8, 9],         temp: [15, 20, 30, 36], water: [450, 900, 1500],  ph: [6.0, 8.0], soils: { good: ['black', 'loamy', 'alluvial', 'clay'], poor: ['sandy', 'laterite'] }, rdf: [30, 60, 30], npkLike: 'blackgram' },
  jowar:       { months: [10, 11, 12, 1, 2],   temp: [12, 18, 30, 36], water: [150, 350, 700],   humidity: [null, 80], ph: [6.0, 8.5], soils: { good: ['black', 'clay', 'loamy'], poor: ['sandy', 'laterite'] }, rdf: [80, 40, 40], npkLike: 'maize' },
  bajra:       { months: [6, 7, 8, 9],         temp: [20, 25, 33, 40], water: [250, 450, 900],   ph: [6.5, 8.5], soils: { good: ['sandy', 'loamy', 'red', 'black'], poor: ['clay'] }, rdf: [50, 25, 25], npkLike: 'maize' },
  wheat:       { months: [11, 12, 1, 2, 3],    temp: [7, 12, 22, 30],  water: [250, 450, 900],   humidity: [null, 80], ph: [6.0, 8.0], soils: { good: ['loamy', 'alluvial', 'black', 'clay'], poor: ['sandy'] }, rdf: [120, 60, 40], npkLike: 'maize' },
  ragi:        { months: [6, 7, 8, 9, 10],     temp: [16, 22, 30, 36], water: [500, 1000, 2500], ph: [5.0, 7.5], soils: { good: ['laterite', 'red', 'loamy', 'sandy'], poor: ['clay'] }, rdf: [60, 30, 30], npkLike: 'maize' },
  groundnut:   { months: [6, 7, 8, 9],         temp: [18, 22, 32, 38], water: [400, 700, 1300],  ph: [6.0, 7.8], soils: { good: ['sandy', 'loamy', 'red'], poor: ['clay'] }, rdf: [25, 50, 0], npkLike: 'mungbean' },
  sunflower:   { months: [7, 8, 9, 10],        temp: [16, 20, 30, 36], water: [300, 600, 1100],  ph: [6.0, 8.0], soils: { good: ['black', 'loamy', 'alluvial', 'red'], poor: ['laterite'] }, rdf: [60, 30, 30], npkLike: 'maize' },
  onion:       { months: [11, 12, 1, 2, 3],    temp: [10, 15, 25, 32], water: [300, 500, 900],   humidity: [null, 70], ph: [6.0, 7.8], soils: { good: ['loamy', 'alluvial', 'red', 'black'], poor: ['clay'] }, rdf: [100, 50, 50], npkLike: 'watermelon' },
  turmeric:    { months: [6, 7, 8, 9, 10, 11, 12, 1], temp: [18, 22, 30, 35], water: [1000, 1500, 2500], ph: [5.5, 7.5], soils: { good: ['loamy', 'red', 'black', 'alluvial'], poor: ['clay', 'sandy'] }, rdf: [200, 100, 100], npkLike: 'banana' },
  sugarcane:   { months: YEAR, season: 'Annual', dryMonths: 2, temp: [15, 20, 30, 36], water: [1800, 2800, 5000], cold: { min: [5, 12] }, ph: [6.5, 8.0], soils: { good: ['black', 'alluvial', 'loamy', 'clay'], poor: ['sandy', 'laterite'] }, rdf: [250, 115, 115], npkLike: 'banana' },
  cashew:      { months: YEAR, dryMonths: 7, temp: [18, 24, 32, 36], water: [1000, 2000, 4000], cold: { min: [7, 15] }, elevation: [null, 0, 600, 1000], ph: [4.5, 6.5], soils: { good: ['laterite', 'red', 'sandy', 'loamy'], poor: ['clay', 'black'] }, rdf: [100, 40, 40], npkLike: 'mango' },

  coffee:      { months: YEAR, dryMonths: 5, temp: [14, 18, 26, 30], water: [1500, 2500, 4000], humidity: [60, null], cold: { min: [6, 12] }, elevation: [200, 700, 1800, 2300], ph: [5.0, 6.5], soils: { good: ['laterite', 'red', 'loamy'], poor: ['black', 'sandy'] }, rdf: [120, 90, 120] },
};

export const SEASON_OF = (crop) => {
  if (REQUIREMENTS[crop].season) return REQUIREMENTS[crop].season;
  const m = REQUIREMENTS[crop].months;
  if (m.length === 12) return 'Orchard';
  if (m[0] >= 10 || m[0] === 1) return 'Rabi'; // sown after the monsoon
  if (m[0] <= 3) return 'Zaid';
  return 'Kharif';
};

/** Whether a crop belongs to a season the farmer picked (kharif, rabi, zaid, orchard). */
export function inSeasonOf(crop, season) {
  const own = SEASON_OF(crop);
  // Sugarcane is planted in July–Aug (adsali), Oct–Nov (pre-seasonal) or Jan–Feb (suru).
  if (own === 'Annual') return ['kharif', 'rabi', 'zaid'].includes(season);
  return own.toLowerCase() === season;
}

export const SOWING = {
  Kharif: 'Sow in June–July with the monsoon',
  Rabi: 'Sow in October–November after the monsoon',
  Zaid: 'Sow in February–March (needs irrigation)',
  Orchard: 'Plant saplings at the start of the monsoon (June–July)',
  Annual: 'Plant in July–August (adsali), October–November (pre-seasonal) or January–February (suru); needs assured irrigation',
};

/**
 * Typical pH by soil type, used when the farmer has no soil test.
 * (Indian soil survey averages.)
 */
export const TYPICAL_PH = {
  alluvial: 7.2, black: 7.8, red: 6.3, laterite: 5.5, sandy: 7.6, clay: 7.0, loamy: 6.8, other: 7.0,
};
