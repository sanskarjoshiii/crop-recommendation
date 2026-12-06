/**
 * Farmers read N, P and K off a Soil Health Card, where they are rated Low / Medium / High
 * against ICAR thresholds (available kg/ha). The dataset uses a different relative scale
 * (N 0-140, P 5-145, K 5-205). This maps one onto the other band-by-band, so a farmer can
 * type the card's number, or just tap its rating, and either works.
 *
 *            Soil Health Card (kg/ha)          dataset scale
 *            low      medium     high          low      medium     high
 *   N        0-280    280-560    560-900       0-45     45-90      90-140
 *   P        0-10     10-25      25-60         5-30     30-70      70-145
 *   K        0-110    110-280    280-600       5-25     25-60      60-205
 */
const BANDS = {
  N: { card: [0, 280, 560, 900], model: [0, 45, 90, 140] },
  P: { card: [0, 10, 25, 60], model: [5, 30, 70, 145] },
  K: { card: [0, 110, 280, 600], model: [5, 25, 60, 205] },
};

const LEVEL_POS = { low: 0.5, medium: 1.5, high: 2.5 }; // middle of each band

/** Card value (kg/ha) → model scale. */
export function cardToModel(nutrient, value) {
  const { card, model } = BANDS[nutrient];
  const v = Math.max(card[0], Math.min(card[3], value));
  for (let i = 0; i < 3; i++) {
    if (v <= card[i + 1]) {
      const f = (v - card[i]) / (card[i + 1] - card[i]);
      return model[i] + f * (model[i + 1] - model[i]);
    }
  }
  return model[3];
}

/** Low / Medium / High → model scale. */
export function levelToModel(nutrient, level) {
  const pos = LEVEL_POS[String(level).toLowerCase()];
  if (pos == null) return null;
  const { model } = BANDS[nutrient];
  const i = Math.floor(pos);
  return model[i] + (pos - i) * (model[i + 1] - model[i]);
}

export function levelOf(nutrient, modelValue) {
  const { model } = BANDS[nutrient];
  return modelValue < model[1] ? 'low' : modelValue < model[2] ? 'medium' : 'high';
}

/**
 * Normalises whatever the farmer sent into model-scale N, P, K plus pH.
 * Accepts per nutrient either { level: 'low'|'medium'|'high' } or { value: <card kg/ha> }.
 */
export function normaliseSoil(input = {}) {
  const out = {};
  const levels = {};
  for (const n of ['N', 'P', 'K']) {
    const raw = input[n];
    let v = null;
    if (raw && typeof raw === 'object') {
      if (raw.level) v = levelToModel(n, raw.level);
      else if (Number.isFinite(Number(raw.value))) v = cardToModel(n, Number(raw.value));
    } else if (typeof raw === 'string' && LEVEL_POS[raw.toLowerCase()] != null) {
      v = levelToModel(n, raw);
    } else if (Number.isFinite(Number(raw)) && raw !== '' && raw != null) {
      v = cardToModel(n, Number(raw));
    }
    if (v == null) v = levelToModel(n, 'medium'); // no soil test → assume medium
    out[n] = Math.round(v * 10) / 10;
    levels[n] = levelOf(n, out[n]);
  }
  return { soil: out, levels };
}
