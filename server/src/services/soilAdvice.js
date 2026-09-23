/**
 * Soil improvement guidance.
 *
 * Reuses the model's own per-crop statistics: the gap between the user's soil and the
 * target crop's learned mean is exactly what the negative Shapley contributions are
 * pointing at, so the advice is consistent with the explanation shown alongside it.
 *
 * Nutrient gaps are converted to fertiliser quantities using standard nutrient contents:
 *   Urea 46% N · DAP 46% P₂O₅ (plus 18% N) · MOP 60% K₂O
 * Dataset N/P/K are kg/ha; quantities are reported per acre (1 ha = 2.471 acres).
 *
 * These are indicative starting points, not a prescription — actual doses depend on soil
 * type, organic carbon and local recommendations, and should be split across the season.
 */

const HA_PER_ACRE = 1 / 2.471;

const AMENDMENTS = {
  N: { name: 'Urea', content: 0.46, nutrient: 'nitrogen' },
  P: { name: 'DAP', content: 0.46, nutrient: 'phosphorus' },
  K: { name: 'MOP (Muriate of Potash)', content: 0.6, nutrient: 'potassium' },
};

/**
 * @param soil     { N, P, K, ph } as entered by the user
 * @param explain  output of GaussianNB.explain() for the chosen crop
 * @param cropLabel display name of the crop
 */
export function buildSoilAdvice(soil, explain, cropLabel) {
  const byFeature = Object.fromEntries(explain.contributions.map((c) => [c.feature, c]));
  const actions = [];

  for (const key of ['N', 'P', 'K']) {
    const c = byFeature[key];
    if (!c) continue;

    const gap = c.idealMean - c.value; // kg/ha
    const a = AMENDMENTS[key];

    // Within one standard deviation is already adequate — don't invent work.
    if (Math.abs(c.z) <= 1) {
      actions.push({
        parameter: c.label,
        status: 'adequate',
        severity: 'none',
        message: `${cap(a.nutrient)} is already in the right range for ${cropLabel}.`,
      });
      continue;
    }

    if (gap > 0) {
      const perAcre = (gap / a.content) * HA_PER_ACRE;
      actions.push({
        parameter: c.label,
        status: 'deficient',
        severity: Math.abs(c.z) > 2 ? 'high' : 'moderate',
        gap: round(gap, 1),
        message:
          `${cap(a.nutrient)} is about ${round(gap, 0)} kg/ha short of what ${cropLabel} needs ` +
          `(${c.value} vs about ${c.idealMean}).`,
        action: `Apply roughly ${round(perAcre, 0)} kg of ${a.name} per acre, split across the season.`,
      });
    } else {
      actions.push({
        parameter: c.label,
        status: 'excess',
        severity: Math.abs(c.z) > 2 ? 'high' : 'moderate',
        gap: round(gap, 1),
        message:
          `${cap(a.nutrient)} is about ${round(-gap, 0)} kg/ha higher than ${cropLabel} needs ` +
          `(${c.value} vs about ${c.idealMean}).`,
        action: `Reduce or skip ${a.name} this season — excess ${a.nutrient} wastes money and can delay maturity.`,
      });
    }
  }

  // pH is corrected with amendments rather than fertiliser.
  const ph = byFeature.ph;
  if (ph) {
    if (Math.abs(ph.z) <= 1) {
      actions.push({
        parameter: 'Soil pH',
        status: 'adequate',
        severity: 'none',
        message: `Soil pH of ${ph.value} suits ${cropLabel} well.`,
      });
    } else if (ph.value < ph.idealMean) {
      actions.push({
        parameter: 'Soil pH',
        status: 'acidic',
        severity: ph.value < 5.5 ? 'high' : 'moderate',
        message: `Soil pH is ${ph.value}, more acidic than the ${ph.idealMin}–${ph.idealMax} ${cropLabel} prefers.`,
        action:
          'Apply agricultural lime before sowing — commonly 200–400 kg per acre depending on soil ' +
          'texture. Re-test after one season, as lime acts slowly.',
      });
    } else {
      actions.push({
        parameter: 'Soil pH',
        status: 'alkaline',
        severity: ph.value > 8.5 ? 'high' : 'moderate',
        message: `Soil pH is ${ph.value}, more alkaline than the ${ph.idealMin}–${ph.idealMax} ${cropLabel} prefers.`,
        action:
          'Apply gypsum, or work in well-rotted organic matter or green manure, to bring pH down ' +
          'gradually. Elemental sulphur is an option where alkalinity is severe.',
      });
    }
  }

  const priority = { high: 0, moderate: 1, none: 2 };
  actions.sort((a, b) => priority[a.severity] - priority[b.severity]);

  const issues = actions.filter((a) => a.severity !== 'none');

  return {
    crop: cropLabel,
    actions,
    summary: issues.length
      ? `${issues.length} soil ${issues.length === 1 ? 'parameter needs' : 'parameters need'} attention before sowing ${cropLabel}.`
      : `Your soil is well suited to ${cropLabel} as it is — no corrective action needed.`,
    disclaimer:
      'Indicative quantities based on standard nutrient contents. Confirm against your soil ' +
      'health card and local agricultural extension advice before applying.',
  };
}

function cap(s) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function round(v, p) {
  const f = 10 ** p;
  return Math.round(v * f) / f;
}
