/**
 * Per-crop agronomic and economic reference data: the 22 dataset crops and 12 crops added
 * because they are major in Maharashtra.
 *
 * IMPORTANT — these are *indicative reference figures* for Indian conditions, compiled
 * for decision support. They are not measured values and not live market data. Costs and
 * yields vary substantially by state, season, input prices and irrigation. The UI labels
 * them as indicative wherever they are shown.
 *
 *   durationDays     days from sowing to harvest. For perennials, the annual bearing cycle.
 *   establishmentYears  perennials only: years from planting until first commercial yield.
 *   costPerAcre      indicative cost of cultivation, Rs/acre, for one season.
 *   yieldPerAcre     indicative yield in quintals/acre (1 quintal = 100 kg).
 *   water            relative irrigation requirement.
 *   season           typical Indian cropping season.
 */

export const CROP_META = {
  rice:        { label: 'Rice',         category: 'Cereal',  durationDays: 120, costPerAcre: 25000,  yieldPerAcre: 25,  water: 'high',   season: 'Kharif' },
  maize:       { label: 'Maize',        category: 'Cereal',  durationDays: 100, costPerAcre: 20000,  yieldPerAcre: 22,  water: 'medium', season: 'Kharif' },

  chickpea:    { label: 'Chickpea',     category: 'Pulse',   durationDays: 110, costPerAcre: 18000,  yieldPerAcre: 8,   water: 'low',    season: 'Rabi'   },
  kidneybeans: { label: 'Kidney Beans', category: 'Pulse',   durationDays: 120, costPerAcre: 22000,  yieldPerAcre: 7,   water: 'medium', season: 'Kharif' },
  pigeonpeas:  { label: 'Pigeon Peas',  category: 'Pulse',   durationDays: 160, costPerAcre: 20000,  yieldPerAcre: 8,   water: 'low',    season: 'Kharif' },
  mothbeans:   { label: 'Moth Beans',   category: 'Pulse',   durationDays: 75,  costPerAcre: 10000,  yieldPerAcre: 4,   water: 'low',    season: 'Kharif' },
  mungbean:    { label: 'Mung Bean',    category: 'Pulse',   durationDays: 65,  costPerAcre: 14000,  yieldPerAcre: 5,   water: 'low',    season: 'Kharif' },
  blackgram:   { label: 'Black Gram',   category: 'Pulse',   durationDays: 80,  costPerAcre: 14000,  yieldPerAcre: 5,   water: 'low',    season: 'Kharif' },
  lentil:      { label: 'Lentil',       category: 'Pulse',   durationDays: 110, costPerAcre: 16000,  yieldPerAcre: 7,   water: 'low',    season: 'Rabi'   },

  cotton:      { label: 'Cotton',       category: 'Cash',    durationDays: 180, costPerAcre: 35000,  yieldPerAcre: 10,  water: 'medium', season: 'Kharif' },
  jute:        { label: 'Jute',         category: 'Fibre',   durationDays: 120, costPerAcre: 18000,  yieldPerAcre: 12,  water: 'high',   season: 'Kharif' },

  watermelon:  { label: 'Watermelon',   category: 'Fruit',   durationDays: 85,  costPerAcre: 30000,  yieldPerAcre: 100, water: 'medium', season: 'Zaid'   },
  muskmelon:   { label: 'Muskmelon',    category: 'Fruit',   durationDays: 80,  costPerAcre: 28000,  yieldPerAcre: 80,  water: 'medium', season: 'Zaid'   },
  banana:      { label: 'Banana',       category: 'Fruit',   durationDays: 300, costPerAcre: 90000,  yieldPerAcre: 250, water: 'high',   season: 'Year-round' },
  papaya:      { label: 'Papaya',       category: 'Fruit',   durationDays: 300, costPerAcre: 70000,  yieldPerAcre: 200, water: 'medium', season: 'Year-round' },

  mango:       { label: 'Mango',        category: 'Fruit',   durationDays: 150, costPerAcre: 45000,  yieldPerAcre: 30,  water: 'medium', season: 'Perennial', perennial: true, establishmentYears: 5 },
  apple:       { label: 'Apple',        category: 'Fruit',   durationDays: 180, costPerAcre: 80000,  yieldPerAcre: 40,  water: 'medium', season: 'Perennial', perennial: true, establishmentYears: 5 },
  grapes:      { label: 'Grapes',       category: 'Fruit',   durationDays: 150, costPerAcre: 120000, yieldPerAcre: 100, water: 'medium', season: 'Perennial', perennial: true, establishmentYears: 3 },
  orange:      { label: 'Orange',       category: 'Fruit',   durationDays: 240, costPerAcre: 55000,  yieldPerAcre: 60,  water: 'medium', season: 'Perennial', perennial: true, establishmentYears: 4 },
  pomegranate: { label: 'Pomegranate',  category: 'Fruit',   durationDays: 180, costPerAcre: 60000,  yieldPerAcre: 40,  water: 'low',    season: 'Perennial', perennial: true, establishmentYears: 3 },
  coconut:     { label: 'Coconut',      category: 'Plantation', durationDays: 365, costPerAcre: 40000, yieldPerAcre: 60, water: 'high',  season: 'Perennial', perennial: true, establishmentYears: 6 },
  soybean:     { label: 'Soybean',      category: 'Oilseed', durationDays: 100, costPerAcre: 20000,  yieldPerAcre: 9,   water: 'medium', season: 'Kharif' },
  jowar:       { label: 'Jowar (rabi)', category: 'Cereal',  durationDays: 115, costPerAcre: 12000,  yieldPerAcre: 8,   water: 'low',    season: 'Rabi'   },
  bajra:       { label: 'Bajra',        category: 'Cereal',  durationDays: 85,  costPerAcre: 11000,  yieldPerAcre: 8,   water: 'low',    season: 'Kharif' },
  wheat:       { label: 'Wheat',        category: 'Cereal',  durationDays: 115, costPerAcre: 22000,  yieldPerAcre: 14,  water: 'medium', season: 'Rabi'   },
  ragi:        { label: 'Ragi (nachni)', category: 'Cereal', durationDays: 110, costPerAcre: 12000,  yieldPerAcre: 6,   water: 'low',    season: 'Kharif' },
  groundnut:   { label: 'Groundnut',    category: 'Oilseed', durationDays: 110, costPerAcre: 25000,  yieldPerAcre: 8,   water: 'medium', season: 'Kharif' },
  sunflower:   { label: 'Sunflower',    category: 'Oilseed', durationDays: 95,  costPerAcre: 15000,  yieldPerAcre: 5,   water: 'low',    season: 'Kharif' },
  onion:       { label: 'Onion',        category: 'Vegetable', durationDays: 120, costPerAcre: 65000, yieldPerAcre: 100, water: 'medium', season: 'Rabi' },
  turmeric:    { label: 'Turmeric',     category: 'Spice',   durationDays: 240, costPerAcre: 90000,  yieldPerAcre: 25,  water: 'medium', season: 'Kharif' },
  sugarcane:   { label: 'Sugarcane',    category: 'Cash',    durationDays: 365, costPerAcre: 75000,  yieldPerAcre: 320, water: 'high',   season: 'Annual' },
  cashew:      { label: 'Cashew',       category: 'Plantation', durationDays: 150, costPerAcre: 30000, yieldPerAcre: 4, water: 'low',   season: 'Perennial', perennial: true, establishmentYears: 3 },
  coffee:      { label: 'Coffee',       category: 'Plantation', durationDays: 270, costPerAcre: 70000, yieldPerAcre: 8,  water: 'medium', season: 'Perennial', perennial: true, establishmentYears: 4 },
};

export const CROP_KEYS = Object.keys(CROP_META);

export function metaFor(crop) {
  return CROP_META[crop] ?? {
    label: crop.charAt(0).toUpperCase() + crop.slice(1),
    category: 'Other',
    durationDays: null,
    costPerAcre: null,
    yieldPerAcre: null,
    water: 'unknown',
    season: 'Unknown',
  };
}

/** Ranges across all crops — used to set sensible slider bounds in the UI. */
export function metaBounds() {
  const costs = CROP_KEYS.map((k) => CROP_META[k].costPerAcre).filter(Boolean);
  const days = CROP_KEYS.map((k) => CROP_META[k].durationDays).filter(Boolean);
  return {
    cost: { min: Math.min(...costs), max: Math.max(...costs) },
    duration: { min: Math.min(...days), max: Math.max(...days) },
  };
}
