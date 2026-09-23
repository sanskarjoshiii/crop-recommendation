/**
 * Weather integration — Open-Meteo (no API key required).
 *
 * Two distinct concerns, deliberately kept separate:
 *
 *  1. getSeasonalConditions()  → what the MODEL is fed.
 *     The training data's temperature/humidity/rainfall columns are growing-season
 *     aggregates, not instantaneous readings — rainfall in particular is *accumulated*
 *     over a season (roughly 20-300 mm). Feeding today's reading into the model would be
 *     a train/serve distribution mismatch producing confident but wrong predictions.
 *     So the model receives ERA5 reanalysis aggregated over the preceding 12 months at
 *     the user's exact coordinates.
 *
 *  2. getCurrentForecast()     → what the USER is SHOWN.
 *     Live conditions and a short forecast, for display only. Never an input to the model.
 */

const GEOCODE_URL = 'https://geocoding-api.open-meteo.com/v1/search';
const REVERSE_URL = 'https://api.bigdatacloud.net/data/reverse-geocode-client';
const ARCHIVE_URL = 'https://archive-api.open-meteo.com/v1/archive';
const FORECAST_URL = 'https://api.open-meteo.com/v1/forecast';

const cache = new Map();
const TTL_MS = 6 * 60 * 60 * 1000; // 6 hours — climate aggregates change slowly.

async function fetchJson(url, { timeout = 15000 } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const res = await fetch(url, { signal: controller.signal, redirect: 'follow' });
    if (!res.ok) throw new Error(`Weather service returned ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

async function cached(key, producer) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.value;
  const value = await producer();
  cache.set(key, { at: Date.now(), value });
  return value;
}

/** Forward geocoding: place name -> coordinates + Indian admin hierarchy. */
export async function searchPlaces(name, count = 6) {
  if (!name || name.trim().length < 2) return [];
  const url = `${GEOCODE_URL}?name=${encodeURIComponent(name.trim())}&count=${count}&language=en&format=json`;
  const data = await fetchJson(url);
  return (data.results ?? []).map((r) => ({
    name: r.name,
    state: r.admin1 ?? '',      // Maharashtra
    district: r.admin2 ?? '',   // Pune
    taluka: r.admin3 ?? '',     // Baramati
    country: r.country ?? '',
    latitude: r.latitude,
    longitude: r.longitude,
    elevation: r.elevation ?? null,
    population: r.population ?? null,
  }));
}

/** Reverse geocoding: coordinates (e.g. from browser GPS) -> administrative names. */
export async function reverseGeocode(latitude, longitude) {
  const url = `${REVERSE_URL}?latitude=${latitude}&longitude=${longitude}&localityLanguage=en`;
  try {
    const d = await fetchJson(url);
    const admin = d.localityInfo?.administrative ?? [];
    const byOrder = (order) => admin.find((a) => a.adminLevel === order)?.name ?? '';
    return {
      state: d.principalSubdivision ?? '',
      district: byOrder(5) || d.city || '',
      taluka: byOrder(6) || '',
      locality: d.locality ?? d.city ?? '',
      postcode: d.postcode ?? '',
      country: d.countryName ?? '',
    };
  } catch {
    // Non-fatal: coordinates alone are sufficient for prediction.
    return null;
  }
}

function isoDate(d) {
  return d.toISOString().slice(0, 10);
}

/**
 * Season aggregates over the preceding 12 months — the model's weather inputs.
 * ERA5 lags real time by roughly 5 days, so the window ends a week back.
 */
export async function getSeasonalConditions(latitude, longitude) {
  const key = `season:${latitude.toFixed(3)},${longitude.toFixed(3)}`;
  return cached(key, async () => {
    const end = new Date(Date.now() - 7 * 86400000);
    const start = new Date(end.getTime() - 365 * 86400000);

    const url =
      `${ARCHIVE_URL}?latitude=${latitude}&longitude=${longitude}` +
      `&start_date=${isoDate(start)}&end_date=${isoDate(end)}` +
      `&daily=temperature_2m_mean,relative_humidity_2m_mean,precipitation_sum&timezone=auto`;

    const data = await fetchJson(url, { timeout: 25000 });
    const daily = data.daily ?? {};
    const temps = (daily.temperature_2m_mean ?? []).filter((v) => v !== null);
    const hums = (daily.relative_humidity_2m_mean ?? []).filter((v) => v !== null);
    const rains = (daily.precipitation_sum ?? []).filter((v) => v !== null);

    if (!temps.length || !hums.length || !rains.length) {
      throw new Error('No climate data available for these coordinates');
    }

    const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
    const sum = (a) => a.reduce((x, y) => x + y, 0);

    // The dataset's `rainfall` column is MEAN MONTHLY rainfall (mm/month), not an annual
    // or season total. This was established by inspecting its per-crop distributions:
    // multiplying each crop's mean by 12 reproduces the real annual rainfall of that
    // crop's Indian growing regions (rice 236 -> 2834 mm/yr, coconut 176 -> 2108,
    // coffee 158 -> 1897, muskmelon 25 -> 296). Feeding an annual total here instead
    // would be roughly 12x out of range and would silently break every prediction.
    const annualRainfall = sum(rains);
    const monthlyRainfall = annualRainfall / 12;

    return {
      temperature: round(mean(temps), 2),
      humidity: round(mean(hums), 2),
      rainfall: round(monthlyRainfall, 2),
      meta: {
        source: 'Open-Meteo ERA5 reanalysis',
        window: { from: isoDate(start), to: isoDate(end) },
        days: temps.length,
        annualRainfall: round(annualRainfall, 1),
        basis:
          'Temperature and humidity are 12-month daily means. Rainfall is mean monthly ' +
          'rainfall (annual total / 12), matching the unit the model was trained on.',
        elevation: data.elevation ?? null,
      },
    };
  });
}

/** Live conditions and short forecast — displayed to the user, not fed to the model. */
export async function getCurrentForecast(latitude, longitude) {
  const key = `now:${latitude.toFixed(3)},${longitude.toFixed(3)}`;
  return cached(key, async () => {
    const url =
      `${FORECAST_URL}?latitude=${latitude}&longitude=${longitude}` +
      `&current=temperature_2m,relative_humidity_2m,precipitation,weather_code` +
      `&daily=temperature_2m_max,temperature_2m_min,precipitation_sum` +
      `&forecast_days=7&timezone=auto`;

    const data = await fetchJson(url);
    const c = data.current ?? {};
    const d = data.daily ?? {};

    return {
      current: {
        temperature: c.temperature_2m ?? null,
        humidity: c.relative_humidity_2m ?? null,
        precipitation: c.precipitation ?? null,
        description: describeWeather(c.weather_code),
      },
      forecast: (d.time ?? []).map((date, i) => ({
        date,
        max: d.temperature_2m_max?.[i] ?? null,
        min: d.temperature_2m_min?.[i] ?? null,
        rain: d.precipitation_sum?.[i] ?? null,
      })),
      note: 'Shown for context only — the recommendation model uses 12-month season averages.',
    };
  });
}

function describeWeather(code) {
  const map = {
    0: 'Clear sky', 1: 'Mainly clear', 2: 'Partly cloudy', 3: 'Overcast',
    45: 'Fog', 48: 'Depositing rime fog',
    51: 'Light drizzle', 53: 'Moderate drizzle', 55: 'Dense drizzle',
    61: 'Slight rain', 63: 'Moderate rain', 65: 'Heavy rain',
    71: 'Slight snow', 73: 'Moderate snow', 75: 'Heavy snow',
    80: 'Rain showers', 81: 'Moderate showers', 82: 'Violent showers',
    95: 'Thunderstorm', 96: 'Thunderstorm with hail', 99: 'Severe thunderstorm',
  };
  return map[code] ?? 'Unknown';
}

function round(v, places) {
  const f = 10 ** places;
  return Math.round(v * f) / f;
}
