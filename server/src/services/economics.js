import { CROP_META, metaFor } from '../data/cropMeta.js';
import { estimateProfit } from './market.js';

/**
 * Constraint engine for the customisation step.
 *
 * Deliberately scores ALL 22 crops rather than re-filtering the original top 3: the
 * agronomically third-best crop may be the best available choice once capital and time
 * are accounted for, and surfacing that is the decision support the system exists for.
 *
 * Crops that violate a hard constraint are returned as `infeasible` WITH the reason,
 * not silently dropped — learning that a crop is excluded solely on duration is itself
 * useful information to a farmer.
 */

const WEIGHTS = {
  suitability: 0.45, // agronomic match for this farm
  profit: 0.25, // Phase 4: expected profit per acre
  budget: 0.15,
  duration: 0.15,
};

/**
 * Converts a worst-parameter deviation into an absolute agronomic fit score in [0,1].
 *
 * Softmax probability cannot be used for this ranking: the posterior on this dataset is
 * extremely peaked, so the leading crop takes ~100% and every other crop rounds to 0,
 * which would leave the suitability weight doing nothing and rank purely on cost.
 *
 * maxAbsZ is the distance of the worst-matching parameter from the crop's own
 * requirement, in standard deviations — scale-free and comparable across crops.
 *
 * The decay is Lorentzian rather than linear so that it never saturates: a linear
 * 1 - z/6 sends every crop beyond 6 SD to exactly 0, which collapses the ordering
 * precisely when conditions suit nothing well and the ranking still needs to
 * distinguish "poor" from "hopeless".
 *
 *   0 SD -> 1.00 · 1 SD -> 0.80 · 2 SD -> 0.50 · 3 SD -> 0.31 · 6 SD -> 0.10 · 24 SD -> 0.007
 */
export function suitabilityFromZ(maxAbsZ) {
  return 1 / (1 + (maxAbsZ / 2) ** 2);
}

/**
 * @param candidates [{ crop, match }] — all 22 crops from the suitability engine
 * @param constraints { budgetPerAcre, maxDurationDays, preferredCrops, farmSize }
 * @param prices      { crop: priceInfo } from market.js
 */
export function applyConstraints(candidates, constraints = {}, prices = {}) {
  const {
    budgetPerAcre = null,
    maxDurationDays = null,
    preferredCrops = [],
    farmSize = 1,
  } = constraints;

  const preferred = new Set(preferredCrops.map((c) => c.toLowerCase()));
  const feasible = [];
  const infeasible = [];

  for (const { crop, match } of candidates) {
    const meta = metaFor(crop);
    const suitability = match / 100;
    const profit = estimateProfit(meta, prices[crop], match, farmSize);
    const totalCost = meta.costPerAcre != null ? meta.costPerAcre * farmSize : null;
    const reasons = [];

    if (preferred.size && !preferred.has(crop)) continue;

    if (budgetPerAcre != null && meta.costPerAcre != null && meta.costPerAcre > budgetPerAcre) {
      const short = meta.costPerAcre - budgetPerAcre;
      reasons.push(
        `Needs about ₹${fmt(meta.costPerAcre)}/acre — ₹${fmt(short)} more per acre than your budget.`
      );
    }

    if (maxDurationDays != null && meta.durationDays != null && meta.durationDays > maxDurationDays) {
      reasons.push(
        `Takes about ${meta.durationDays} days to harvest — ${meta.durationDays - maxDurationDays} days longer than you want.`
      );
    }

    if (meta.perennial && maxDurationDays != null) {
      reasons.push(
        `A perennial crop: about ${meta.establishmentYears} years from planting to the first commercial harvest.`
      );
    }

    const entry = {
      crop,
      label: meta.label,
      category: meta.category,
      match,
      suitability: round(suitability, 4),
      profit,
      durationDays: meta.durationDays,
      costPerAcre: meta.costPerAcre,
      totalCost,
      yieldPerAcre: meta.yieldPerAcre,
      water: meta.water,
      season: meta.season,
      perennial: !!meta.perennial,
      establishmentYears: meta.establishmentYears ?? null,
    };

    if (reasons.length) {
      infeasible.push({ ...entry, reasons });
      continue;
    }

    // Fit scores in [0,1]: 1 = comfortably within the constraint.
    const budgetFit =
      budgetPerAcre == null || meta.costPerAcre == null
        ? 0.5
        : clamp01(1 - meta.costPerAcre / budgetPerAcre);

    const durationFit =
      maxDurationDays == null || meta.durationDays == null
        ? 0.5
        : clamp01(1 - meta.durationDays / maxDurationDays);

    entry.profitPerAcre = profit?.profitPerAcre ?? 0;
    entry.budgetFit = round(budgetFit, 3);
    entry.durationFit = round(durationFit, 3);
    feasible.push(entry);
  }

  // Profit is scored relative to the best feasible option, so it is comparable.
  const best = Math.max(1, ...feasible.map((e) => e.profitPerAcre));
  for (const e of feasible) {
    // Weak matches can't win on price alone: profit only counts in proportion to fit.
    e.profitFit = round(clamp01(e.profitPerAcre / best) * e.suitability, 3);
    e.score = round(
      WEIGHTS.suitability * e.suitability + WEIGHTS.profit * e.profitFit +
        WEIGHTS.budget * e.budgetFit + WEIGHTS.duration * e.durationFit,
      4
    );
  }

  feasible.sort((a, b) => b.score - a.score);
  infeasible.sort((a, b) => b.suitability - a.suitability);

  return {
    feasible,
    infeasible: infeasible.slice(0, 8),
    weights: WEIGHTS,
    applied: {
      budgetPerAcre,
      maxDurationDays,
      preferredCrops: [...preferred],
      farmSize,
    },
  };
}

/** Bounds for the UI's sliders, derived from the data rather than hard-coded. */
export function constraintBounds() {
  const costs = Object.values(CROP_META).map((m) => m.costPerAcre).filter(Boolean);
  const days = Object.values(CROP_META).map((m) => m.durationDays).filter(Boolean);
  return {
    budget: { min: Math.min(...costs), max: Math.max(...costs) },
    duration: { min: Math.min(...days), max: Math.max(...days) },
  };
}

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

function round(v, p) {
  const f = 10 ** p;
  return Math.round(v * f) / f;
}

function fmt(n) {
  return Math.round(n).toLocaleString('en-IN');
}
