import { REQUIREMENTS } from '../data/cropRequirements.js';

/**
 * Phase 5 — quantified soil improvement, following the Soil Health Card method:
 *
 *   1. Start from the crop's Recommended Dose of Fertiliser (RDF, kg N-P2O5-K2O per ha).
 *   2. Adjust by the soil test rating: Low → +25%, Medium → as is, High → −25%.
 *   3. Supply P2O5 with DAP (46% P2O5, 18% N), credit DAP's nitrogen, top up N with
 *      Urea (46% N), and K2O with MOP (60% K2O).
 *   4. Correct pH: lime for acidic soil (dose by soil texture), gypsum for alkaline.
 *   5. Always: organic matter (FYM / compost).
 *
 * Quantities are per acre (1 ha = 2.471 acres). Indicative — confirm with the local KVK.
 */

const ACRE = 1 / 2.471;
const ADJUST = { low: 1.25, medium: 1, high: 0.75 };
// Agricultural lime needed to raise pH by ~0.5, kg per acre, by soil texture.
const LIME_PER_HALF_PH = { sandy: 200, red: 300, laterite: 350, loamy: 350, alluvial: 400, black: 500, clay: 500, other: 350 };

/**
 * @param soil      { N, P, K, ph }        model-scale values
 * @param levels    { N, P, K } 'low'|'medium'|'high'
 * @param crop      crop key
 * @param cropLabel display name
 * @param opts      { soilType, tested: { N, P, K, ph } booleans, farmSize }
 */
export function buildSoilAdvice(soil, levels, crop, cropLabel, opts = {}) {
  const req = REQUIREMENTS[crop];
  const { soilType = 'other', tested = {}, farmSize = 1 } = opts;
  const [rN, rP, rK] = req.rdf;
  const n = rN * ADJUST[levels.N];
  const p = rP * ADJUST[levels.P];
  const k = rK * ADJUST[levels.K];

  const dap = p / 0.46;
  const urea = Math.max(0, n - dap * 0.18) / 0.46;
  const mop = k / 0.6;
  const perAcre = (kg) => Math.round(kg * ACRE);

  const fertilisers = [
    { name: 'DAP', purpose: 'Phosphorus (and some nitrogen)', kgPerAcre: perAcre(dap), when: 'All at sowing / planting, as basal dose' },
    { name: 'Urea', purpose: 'Nitrogen', kgPerAcre: perAcre(urea), when: req.months.length === 12 ? 'Split into 3 doses through the year' : 'Half at sowing, half 30–45 days later' },
    { name: 'MOP (Potash)', purpose: 'Potassium', kgPerAcre: perAcre(mop), when: 'At sowing; for fruit crops split with urea' },
  ].filter((f) => f.kgPerAcre > 0);

  for (const f of fertilisers) {
    f.bags = Math.round((f.kgPerAcre / 50) * 10) / 10; // 50 kg bags
    f.farmKg = Math.round(f.kgPerAcre * farmSize);
  }

  const actions = [];
  for (const [key, word] of [['N', 'Nitrogen'], ['P', 'Phosphorus'], ['K', 'Potassium']]) {
    const lv = levels[key];
    actions.push({
      parameter: word,
      status: lv,
      severity: lv === 'low' ? 'moderate' : 'none',
      message: !tested[key]
        ? `${word}: no soil test value — assumed medium.`
        : lv === 'low' ? `${word} is LOW — dose increased by 25%.`
        : lv === 'high' ? `${word} is HIGH — dose reduced by 25%, saving money.`
        : `${word} is MEDIUM — standard dose.`,
    });
  }

  const [phMin, phMax] = req.ph;
  if (soil.ph < phMin - 0.3) {
    const steps = Math.ceil((phMin - soil.ph) / 0.5);
    const lime = Math.min(2000, steps * (LIME_PER_HALF_PH[soilType] ?? 350));
    actions.unshift({
      parameter: 'Soil pH', status: 'acidic', severity: soil.ph < phMin - 0.8 ? 'high' : 'moderate',
      message: `Soil is acidic (pH ${soil.ph}); ${cropLabel} needs ${phMin}–${phMax}.`,
      action: `Spread about ${lime} kg agricultural lime per acre 3–4 weeks before sowing. Re-test next season.`,
    });
  } else if (soil.ph > phMax + 0.3) {
    const gypsum = soil.ph > 8.5 ? 1000 : 400;
    actions.unshift({
      parameter: 'Soil pH', status: 'alkaline', severity: soil.ph > 8.5 ? 'high' : 'moderate',
      message: `Soil is alkaline (pH ${soil.ph}); ${cropLabel} needs ${phMin}–${phMax}.`,
      action: `Apply about ${gypsum} kg gypsum per acre and add organic matter. Use acid-forming fertilisers (ammonium sulphate) where possible.`,
    });
  } else {
    actions.unshift({ parameter: 'Soil pH', status: 'adequate', severity: 'none', message: `Soil pH ${soil.ph} is right for ${cropLabel}.` });
  }

  const issues = actions.filter((a) => a.severity !== 'none').length;
  return {
    crop: cropLabel,
    fertilisers,
    organic: 'Add 4 tonnes of well-rotted farmyard manure (FYM) or 1 tonne vermicompost per acre before ploughing — it improves every nutrient and water holding.',
    actions,
    summary: issues
      ? `${issues} soil ${issues === 1 ? 'issue needs' : 'issues need'} attention before sowing ${cropLabel}.`
      : `Your soil suits ${cropLabel}. Apply the standard fertiliser dose below.`,
    disclaimer: 'Based on ICAR recommended doses adjusted by soil test rating. Confirm with your Soil Health Card or the local Krishi Vigyan Kendra.',
  };
}
