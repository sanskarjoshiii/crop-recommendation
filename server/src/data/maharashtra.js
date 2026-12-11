/**
 * Maharashtra's six agricultural regions and the crops farmers there actually grow.
 *
 * Climate and soil alone rate many crops almost equally well on Deccan black soil; what
 * separates them in practice is local practice: markets, sugar factories, seed supply and
 * know-how. The suitability engine uses this as one more factor ("local") for farms in
 * Maharashtra only, so advice elsewhere in India is unchanged.
 *
 *   major   main crops of the region (district agriculture plans, MPKV / VNMKV / PDKV / BSKKV
 *           zone recommendations)
 *   grown   commonly grown, on a smaller area
 *
 * Crop names are the engine's keys. 'jowar' is rabi jowar, which belongs to the Deccan
 * plateau (Western Maharashtra, Marathwada, Ahmednagar), not Vidarbha or Konkan.
 * These lists are general agronomic knowledge: check them against the district plans.
 */

export const REGIONS = {
  konkan: {
    name: 'Konkan',
    major: ['rice', 'mango', 'cashew', 'coconut'],
    grown: ['ragi', 'banana', 'groundnut', 'blackgram', 'papaya', 'watermelon', 'turmeric'],
  },
  north: {
    name: 'North Maharashtra',
    major: ['onion', 'grapes', 'cotton', 'banana', 'maize', 'bajra', 'sugarcane'],
    grown: ['soybean', 'wheat', 'chickpea', 'jowar', 'pomegranate', 'groundnut', 'pigeonpeas', 'mungbean', 'papaya', 'watermelon', 'muskmelon'],
  },
  western: {
    name: 'Western Maharashtra',
    major: ['sugarcane', 'jowar', 'soybean', 'pomegranate', 'grapes', 'onion'],
    grown: ['wheat', 'chickpea', 'groundnut', 'bajra', 'maize', 'rice', 'turmeric', 'pigeonpeas', 'banana', 'sunflower'],
  },
  marathwada: {
    name: 'Marathwada',
    major: ['soybean', 'cotton', 'pigeonpeas', 'jowar', 'chickpea'],
    grown: ['bajra', 'sugarcane', 'mungbean', 'blackgram', 'wheat', 'maize', 'sunflower', 'turmeric', 'pomegranate', 'orange'],
  },
  westVidarbha: {
    name: 'West Vidarbha',
    major: ['cotton', 'soybean', 'pigeonpeas', 'chickpea', 'orange'],
    grown: ['wheat', 'mungbean', 'blackgram', 'sunflower', 'turmeric', 'banana', 'maize'],
  },
  eastVidarbha: {
    name: 'East Vidarbha',
    major: ['rice', 'cotton', 'soybean', 'pigeonpeas', 'orange'],
    grown: ['chickpea', 'wheat', 'mungbean', 'blackgram', 'maize', 'lentil'],
  },
};

// District headquarters [lat, lon] by region. Old and new names both listed.
const DISTRICTS = {
  konkan: {
    'mumbai': [18.94, 72.83], 'mumbai city': [18.94, 72.83], 'mumbai suburban': [19.08, 72.88],
    'thane': [19.22, 72.98], 'palghar': [19.70, 72.77], 'raigad': [18.64, 72.87],
    'ratnagiri': [16.99, 73.30], 'sindhudurg': [16.11, 73.69],
  },
  north: {
    'nashik': [20.00, 73.79], 'ahmednagar': [19.09, 74.74], 'ahilyanagar': [19.09, 74.74],
    'jalgaon': [21.00, 75.56], 'dhule': [20.90, 74.77], 'nandurbar': [21.37, 74.24],
  },
  western: {
    'pune': [18.52, 73.86], 'satara': [17.69, 74.00], 'sangli': [16.85, 74.58],
    'solapur': [17.68, 75.91], 'kolhapur': [16.70, 74.24],
  },
  marathwada: {
    'aurangabad': [19.88, 75.34], 'chhatrapati sambhajinagar': [19.88, 75.34], 'jalna': [19.84, 75.88],
    'beed': [18.99, 75.76], 'bid': [18.99, 75.76], 'latur': [18.40, 76.56],
    'osmanabad': [18.18, 76.04], 'dharashiv': [18.18, 76.04], 'nanded': [19.15, 77.31],
    'parbhani': [19.27, 76.77], 'hingoli': [19.72, 77.15],
  },
  westVidarbha: {
    'amravati': [20.93, 77.75], 'akola': [20.71, 77.00], 'washim': [20.11, 77.13],
    'buldhana': [20.53, 76.18], 'buldana': [20.53, 76.18], 'yavatmal': [20.39, 78.12],
  },
  eastVidarbha: {
    'nagpur': [21.15, 79.09], 'wardha': [20.74, 78.60], 'bhandara': [21.17, 79.65],
    'gondia': [21.46, 80.19], 'gondiya': [21.46, 80.19], 'chandrapur': [19.96, 79.30],
    'gadchiroli': [20.18, 80.00],
  },
};

const BY_NAME = new Map(Object.entries(DISTRICTS).flatMap(([region, d]) => Object.keys(d).map((n) => [n, region])));
const HQS = Object.entries(DISTRICTS).flatMap(([region, d]) => Object.entries(d).map(([n, [lat, lon]]) => ({ region, n, lat, lon })));

const clean = (s) => String(s ?? '').toLowerCase().replace(/\bdistrict\b/g, '').replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim();

function km(aLat, aLon, bLat, bLon) {
  const r = Math.PI / 180;
  const x = (bLon - aLon) * r * Math.cos(((aLat + bLat) / 2) * r);
  const y = (bLat - aLat) * r;
  return 6371 * Math.hypot(x, y);
}

/**
 * The Maharashtra region of a farm, or null outside Maharashtra.
 * Uses the district name when it is known; otherwise the nearest district headquarters.
 * A farm with no state is placed only if it lies within 60 km of a Maharashtra HQ.
 *
 * @returns { key, name, district, how: 'district' | 'nearest' } | null
 */
export function maharashtraRegion({ state, district, latitude, longitude } = {}) {
  const st = clean(state);
  if (st && st !== 'maharashtra') return null;

  const d = clean(district);
  if (st && d && BY_NAME.has(d)) {
    const key = BY_NAME.get(d);
    return { key, name: REGIONS[key].name, district: d, how: 'district' };
  }
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  let best = null;
  for (const h of HQS) {
    const dist = km(latitude, longitude, h.lat, h.lon);
    if (!best || dist < best.dist) best = { ...h, dist };
  }
  if (!st && best.dist > 60) return null;
  return { key: best.region, name: REGIONS[best.region].name, district: best.n, how: 'nearest' };
}

/** 'major' | 'grown' | 'other' for a crop in a region. */
export function localStanding(regionKey, crop) {
  const r = REGIONS[regionKey];
  if (!r) return null;
  return r.major.includes(crop) ? 'major' : r.grown.includes(crop) ? 'grown' : 'other';
}
