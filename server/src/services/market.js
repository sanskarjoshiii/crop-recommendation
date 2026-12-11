/**
 * Phase 4 — market prices and profit.
 *
 * Live prices: Agmarknet daily mandi prices, published on data.gov.in (free API key,
 * set DATA_GOV_API_KEY in .env). The median modal price across the farmer's state is
 * used, falling back to all-India, then to the reference table below.
 *
 * Reference table: Government MSP 2025-26 for the crops that have one, indicative mandi
 * modal prices for the rest. ₹ per quintal. Always available, so the feature works
 * offline and in a demo even without an API key.
 */

const RESOURCE = 'https://api.data.gov.in/resource/9ef84268-d588-465a-a308-a864a43d0070';
const TTL = 12 * 3600 * 1000;
const cache = new Map();

export const REFERENCE_PRICES = {
  rice:        { price: 2369, basis: 'MSP 2025-26 (paddy, common)' },
  maize:       { price: 2400, basis: 'MSP 2025-26' },
  chickpea:    { price: 5875, basis: 'MSP (gram)' },
  kidneybeans: { price: 9000, basis: 'Indicative mandi price (rajma)' },
  pigeonpeas:  { price: 8000, basis: 'MSP 2025-26 (tur/arhar)' },
  mothbeans:   { price: 6500, basis: 'Indicative mandi price' },
  mungbean:    { price: 8768, basis: 'MSP 2025-26 (moong)' },
  blackgram:   { price: 7800, basis: 'MSP 2025-26 (urad)' },
  lentil:      { price: 7000, basis: 'MSP (masur)' },
  cotton:      { price: 7710, basis: 'MSP 2025-26 (medium staple)' },
  jute:        { price: 5650, basis: 'MSP 2025-26 (raw jute)' },
  watermelon:  { price: 1000, basis: 'Indicative mandi price' },
  muskmelon:   { price: 1500, basis: 'Indicative mandi price' },
  banana:      { price: 1500, basis: 'Indicative mandi price' },
  papaya:      { price: 1500, basis: 'Indicative mandi price' },
  mango:       { price: 4000, basis: 'Indicative mandi price' },
  grapes:      { price: 5000, basis: 'Indicative mandi price' },
  apple:       { price: 8000, basis: 'Indicative mandi price' },
  orange:      { price: 3000, basis: 'Indicative mandi price' },
  pomegranate: { price: 8000, basis: 'Indicative mandi price' },
  coconut:     { price: 2500, basis: 'Indicative mandi price (fresh nuts)' },
  coffee:      { price: 15000, basis: 'Indicative price (coffee cherry)' },
  soybean:     { price: 5328, basis: 'MSP 2025-26 (soybean, yellow)' },
  jowar:       { price: 3699, basis: 'MSP 2025-26 (jowar, hybrid)' },
  bajra:       { price: 2775, basis: 'MSP 2025-26' },
  wheat:       { price: 2585, basis: 'MSP 2026-27' },
  ragi:        { price: 4886, basis: 'MSP 2025-26' },
  groundnut:   { price: 7263, basis: 'MSP 2025-26 (in shell)' },
  sunflower:   { price: 7721, basis: 'MSP 2025-26 (seed)' },
  onion:       { price: 1800, basis: 'Indicative mandi price' },
  turmeric:    { price: 12000, basis: 'Indicative mandi price (dried)' },
  sugarcane:   { price: 355, basis: 'FRP 2025-26 (paid by the sugar mill)' },
  cashew:      { price: 12000, basis: 'Indicative price (raw nuts)' },
};

/** Agmarknet commodity names. */
const AGMARK = {
  rice: 'Paddy(Dhan)(Common)', maize: 'Maize', chickpea: 'Bengal Gram(Gram)(Whole)',
  kidneybeans: 'Rajgir', pigeonpeas: 'Arhar (Tur/Red Gram)(Whole)', mothbeans: 'Moath Dal',
  mungbean: 'Green Gram (Moong)(Whole)', blackgram: 'Black Gram (Urd Beans)(Whole)',
  lentil: 'Lentil (Masur)(Whole)', cotton: 'Cotton', jute: 'Jute', watermelon: 'Water Melon',
  muskmelon: 'Karbuja(Musk Melon)', banana: 'Banana', papaya: 'Papaya', mango: 'Mango',
  grapes: 'Grapes', apple: 'Apple', orange: 'Orange', pomegranate: 'Pomegranate',
  coconut: 'Coconut', coffee: 'Coffee',
  soybean: 'Soyabean', jowar: 'Jowar(Sorghum)', bajra: 'Bajra(Pearl Millet/Cumbu)', wheat: 'Wheat',
  ragi: 'Ragi (Finger Millet)', groundnut: 'Groundnut', sunflower: 'Sunflower',
  onion: 'Onion', turmeric: 'Turmeric', sugarcane: 'Sugarcane', cashew: 'Cashewnuts',
};

async function queryAgmark(key, commodity, state) {
  // data.gov.in has accepted both filter spellings at different times; try both.
  for (const f of ['', '.keyword']) {
    const params = new URLSearchParams({ 'api-key': key, format: 'json', limit: '200' });
    params.set(`filters[commodity${f}]`, commodity);
    if (state) params.set(`filters[state${f}]`, state);
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 8000);
    try {
      const res = await fetch(`${RESOURCE}?${params}`, { signal: ctrl.signal });
      if (!res.ok) continue;
      const data = await res.json();
      const prices = (data.records ?? []).map((r) => Number(r.modal_price)).filter((p) => p > 0);
      if (prices.length) {
        prices.sort((a, b) => a - b);
        const date = (data.records ?? []).map((r) => r.arrival_date).filter(Boolean).sort().at(-1);
        return { price: prices[Math.floor(prices.length / 2)], markets: prices.length, date };
      }
    } catch { /* try next */ } finally {
      clearTimeout(timer);
    }
  }
  return null;
}

/** Price for one crop: live state → live all-India → reference. Never throws. */
export async function getPrice(crop, state = '') {
  const ref = REFERENCE_PRICES[crop] ?? { price: 0, basis: 'Not available' };
  const key = process.env.DATA_GOV_API_KEY;
  if (!key || !AGMARK[crop]) return { crop, ...ref, source: 'reference', live: false };

  const ck = `${crop}:${state}`;
  const hit = cache.get(ck);
  if (hit && Date.now() - hit.at < TTL) return hit.value;

  let value = { crop, ...ref, source: 'reference', live: false };
  const live = (state && (await queryAgmark(key, AGMARK[crop], state))) || (await queryAgmark(key, AGMARK[crop], ''));
  if (live) {
    value = {
      crop,
      price: live.price,
      basis: `Agmarknet median of ${live.markets} mandi reports${live.date ? `, ${live.date}` : ''}`,
      source: 'agmarknet',
      live: true,
    };
  }
  cache.set(ck, { at: Date.now(), value });
  return value;
}

export async function getPrices(crops, state) {
  const out = {};
  // Small batches — the API is rate-limited.
  for (let i = 0; i < crops.length; i += 6) {
    const batch = await Promise.all(crops.slice(i, i + 6).map((c) => getPrice(c, state)));
    for (const p of batch) out[p.crop] = p;
  }
  return out;
}

/**
 * Profit estimate per acre and for the whole farm.
 *
 * Expected yield is the reference yield scaled by how well the farm suits the crop:
 * a 100% match achieves the reference yield, a weak match roughly half of it.
 *     expectedYield = refYield × (0.55 + 0.45 × match)
 * Perennials earn nothing until they start bearing; that wait is reported, not hidden.
 */
export function estimateProfit(meta, priceInfo, match, farmSize = 1) {
  if (!meta.yieldPerAcre || !priceInfo?.price) return null;
  const factor = 0.55 + 0.45 * Math.max(0, Math.min(1, match / 100));
  const yieldPerAcre = Math.round(meta.yieldPerAcre * factor * 10) / 10;
  const revenue = Math.round(yieldPerAcre * priceInfo.price);
  const profit = revenue - meta.costPerAcre;
  return {
    yieldPerAcre,
    pricePerQuintal: priceInfo.price,
    priceBasis: priceInfo.basis,
    liveprice: priceInfo.live,
    revenuePerAcre: revenue,
    costPerAcre: meta.costPerAcre,
    profitPerAcre: profit,
    farmProfit: Math.round(profit * farmSize),
    roi: Math.round((profit / meta.costPerAcre) * 100),
    waitYears: meta.perennial ? meta.establishmentYears : 0,
  };
}
