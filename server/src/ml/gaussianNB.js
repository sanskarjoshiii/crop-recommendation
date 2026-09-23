import { FEATURES, FEATURE_LABELS, FEATURE_SHORT, FEATURE_UNITS } from './dataset.js';

const LOG_2PI = Math.log(2 * Math.PI);

/**
 * Gaussian Naive Bayes with exact Shapley attribution.
 *
 * The model is additive in its features:
 *
 *     log P(y | x) = log P(y) + Σᵢ log P(xᵢ | y) − log Z
 *
 * For an additive model the Shapley value of feature i has a closed form:
 *
 *     φᵢ = log P(xᵢ | y) − E[ log P(Xᵢ | y) ]
 *
 * so attributions are computed exactly rather than approximated by sampling, as the
 * SHAP library must do for non-additive tree ensembles. The expectation term is
 * estimated once at fit time by averaging each feature's log-likelihood over the
 * training rows, and cached per (class, feature).
 *
 * The decomposition is exact: baseline(y) + Σᵢ φᵢ(y) === score(y), asserted by
 * verifyAttribution() below.
 */
export class GaussianNB {
  constructor() {
    this.classes = [];
    this.params = new Map(); // class -> { logPrior, mean[], variance[], expectedLogLik[], baseline }
    this.fitted = false;
  }

  fit(rows) {
    if (!rows.length) throw new Error('Cannot fit on an empty dataset');
    const nFeatures = FEATURES.length;

    const byClass = new Map();
    for (const r of rows) {
      if (!byClass.has(r.y)) byClass.set(r.y, []);
      byClass.get(r.y).push(r.x);
    }

    // Variance smoothing, following sklearn: a small fraction of the largest
    // feature variance, added to every variance to keep the density finite.
    const globalVar = [];
    for (let j = 0; j < nFeatures; j++) {
      const col = rows.map((r) => r.x[j]);
      const mu = col.reduce((a, b) => a + b, 0) / col.length;
      globalVar.push(col.reduce((a, b) => a + (b - mu) ** 2, 0) / col.length);
    }
    const epsilon = 1e-9 * Math.max(...globalVar);

    this.classes = [...byClass.keys()].sort();
    this.params.clear();

    for (const cls of this.classes) {
      const xs = byClass.get(cls);
      const n = xs.length;
      const mean = [];
      const variance = [];

      for (let j = 0; j < nFeatures; j++) {
        const col = xs.map((x) => x[j]);
        const mu = col.reduce((a, b) => a + b, 0) / n;
        const v = col.reduce((a, b) => a + (b - mu) ** 2, 0) / n + epsilon;
        mean.push(mu);
        variance.push(v);
      }

      this.params.set(cls, {
        logPrior: Math.log(n / rows.length),
        mean,
        variance,
        expectedLogLik: null,
        baseline: null,
      });
    }

    // Baseline term: E[ log P(Xᵢ | y) ] over the marginal distribution of each
    // feature, approximated by the empirical training distribution.
    for (const cls of this.classes) {
      const p = this.params.get(cls);
      const expected = [];
      for (let j = 0; j < FEATURES.length; j++) {
        let total = 0;
        for (const r of rows) total += logGaussian(r.x[j], p.mean[j], p.variance[j]);
        expected.push(total / rows.length);
      }
      p.expectedLogLik = expected;
      p.baseline = p.logPrior + expected.reduce((a, b) => a + b, 0);
    }

    this.fitted = true;
    return this;
  }

  /** Unnormalised log-posterior for every class. */
  scores(x) {
    this.#assertFitted();
    const out = new Map();
    for (const cls of this.classes) {
      const p = this.params.get(cls);
      let s = p.logPrior;
      for (let j = 0; j < FEATURES.length; j++) {
        s += logGaussian(x[j], p.mean[j], p.variance[j]);
      }
      out.set(cls, s);
    }
    return out;
  }

  /** Normalised class probabilities, computed in log-space for stability. */
  probabilities(x) {
    const scores = this.scores(x);
    const values = [...scores.values()];
    const max = Math.max(...values);
    let sum = 0;
    for (const v of values) sum += Math.exp(v - max);
    const logSum = max + Math.log(sum);

    const probs = new Map();
    for (const [cls, s] of scores) probs.set(cls, Math.exp(s - logSum));
    return probs;
  }

  predict(x) {
    let best = null;
    let bestScore = -Infinity;
    for (const [cls, s] of this.scores(x)) {
      if (s > bestScore) {
        bestScore = s;
        best = cls;
      }
    }
    return best;
  }

  /** Top-k classes by probability, highest first. */
  predictTopK(x, k = 3) {
    const probs = [...this.probabilities(x).entries()]
      .map(([crop, probability]) => ({ crop, probability }))
      .sort((a, b) => b.probability - a.probability);
    return probs.slice(0, k);
  }

  /**
   * Exact per-feature Shapley attribution for one class.
   * Positive contribution = this value pushed the model toward the crop.
   */
  explain(x, cls) {
    this.#assertFitted();
    const p = this.params.get(cls);
    if (!p) throw new Error(`Unknown crop "${cls}"`);

    const contributions = FEATURES.map((feature, j) => {
      const logLik = logGaussian(x[j], p.mean[j], p.variance[j]);
      const contribution = logLik - p.expectedLogLik[j];
      const sd = Math.sqrt(p.variance[j]);
      const z = (x[j] - p.mean[j]) / sd;

      return {
        feature,
        label: FEATURE_LABELS[feature],
        short: FEATURE_SHORT[feature],
        unit: FEATURE_UNITS[feature],
        value: round(x[j], 2),
        contribution: round(contribution, 4),
        idealMin: round(p.mean[j] - sd, 1),
        idealMax: round(p.mean[j] + sd, 1),
        idealMean: round(p.mean[j], 1),
        z: round(z, 2),
        verdict: verdictFor(z),
        note: noteFor(FEATURE_SHORT[feature], z, contribution),
      };
    });

    // Exact φ values are heavy-tailed: a feature whose class variance is far narrower
    // than the population's (potassium for coffee, say) legitimately earns a contribution
    // an order of magnitude larger than the rest, which would flatten every other bar in
    // a chart. `share` normalises each contribution to a percentage of the total absolute
    // attribution for display, while `contribution` stays exact for verification.
    const totalAbs = contributions.reduce((a, c) => a + Math.abs(c.contribution), 0) || 1;
    for (const c of contributions) {
      c.share = round((100 * c.contribution) / totalAbs, 1);
    }

    // Strongest influence first, regardless of direction.
    const ranked = contributions
      .slice()
      .sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution));

    return {
      crop: cls,
      baseline: round(p.baseline, 4),
      score: round(this.scores(x).get(cls), 4),
      contributions,
      ranked,
      summary: summarise(ranked, cls),
    };
  }

  /**
   * Out-of-distribution check.
   *
   * Softmax confidence is *relative* — it says which crop fits best among the 22, never
   * whether any of them fits at all. For conditions unlike every crop in the training
   * data, the class with the widest variance wins by default and still reports ~100%.
   * (Observed concretely: desert conditions at 11 mm/month rainfall returned coffee at
   * 100%, because coffee tolerates the widest spread across all seven features.)
   *
   * This measures absolute fit instead, as each feature's distance from the predicted
   * crop's own distribution, in standard deviations. A crop cannot be genuinely suitable
   * if one of its requirements is missed by several standard deviations, however high
   * its relative confidence.
   */
  assess(x, cls) {
    this.#assertFitted();
    const p = this.params.get(cls);
    if (!p) throw new Error(`Unknown crop "${cls}"`);

    const details = FEATURES.map((feature, j) => {
      const sd = Math.sqrt(p.variance[j]);
      return {
        feature,
        label: FEATURE_LABELS[feature],
        short: FEATURE_SHORT[feature],
        unit: FEATURE_UNITS[feature],
        value: round(x[j], 2),
        needs: round(p.mean[j], 1),
        z: round((x[j] - p.mean[j]) / sd, 2),
      };
    });

    const maxAbsZ = Math.max(...details.map((d) => Math.abs(d.z)));
    const offending = details
      .filter((d) => Math.abs(d.z) > 2)
      .sort((a, b) => Math.abs(b.z) - Math.abs(a.z));

    const level = maxAbsZ <= 2 ? 'high' : maxAbsZ <= 3.5 ? 'moderate' : 'low';

    let message;
    if (level === 'high') {
      message = 'These conditions closely match where this crop is normally grown.';
    } else {
      const w = offending[0];
      const dir = w.z > 0 ? 'above' : 'below';
      const sds = Math.abs(w.z).toFixed(1);
      const u = w.unit ? ` ${w.unit}` : '';
      message =
        level === 'moderate'
          ? `A workable but imperfect match — ${w.short} is ${sds} standard deviations ${dir} this crop's usual requirement.`
          : `These conditions are unlike anywhere ${crop(cls)} is grown in the training data: ${w.short} (${w.value}${u}) is ${sds} standard deviations ${dir} its requirement of about ${w.needs}${u}. Treat this recommendation with caution.`;
    }

    return { level, maxAbsZ: round(maxAbsZ, 2), offending, message };
  }

  /**
   * Confirms the additive decomposition holds: baseline + Σφᵢ === score.
   * Guards the correctness of every explanation the system produces.
   */
  verifyAttribution(x, cls) {
    const e = this.explain(x, cls);
    const summed = e.contributions.reduce((a, c) => a + c.contribution, 0) + e.baseline;
    return { ok: Math.abs(summed - e.score) < 1e-3, summed, score: e.score };
  }

  #assertFitted() {
    if (!this.fitted) throw new Error('Model has not been fitted');
  }
}

function logGaussian(x, mean, variance) {
  return -0.5 * (LOG_2PI + Math.log(variance)) - (x - mean) ** 2 / (2 * variance);
}

function verdictFor(z) {
  const a = Math.abs(z);
  if (a <= 1) return 'ideal';
  if (a <= 2) return z > 0 ? 'slightly-high' : 'slightly-low';
  return z > 0 ? 'too-high' : 'too-low';
}

function noteFor(label, z, contribution) {
  const helps = contribution > 0;
  switch (verdictFor(z)) {
    case 'ideal':
      return `${label} is in the ideal band for this crop.`;
    case 'slightly-high':
      return `${label} is a little above this crop's preferred range${helps ? ', but still workable' : ''}.`;
    case 'slightly-low':
      return `${label} is a little below this crop's preferred range${helps ? ', but still workable' : ''}.`;
    case 'too-high':
      return `${label} is well above what this crop needs — the main factor counting against it.`;
    default:
      return `${label} is well below what this crop needs — the main factor counting against it.`;
  }
}

function summarise(ranked, cls) {
  const name = crop(cls);

  // Lead with what supports the crop, then name the limiting factor. Concerns are chosen
  // by z-score rather than by φ, because z is scale-free: a feature can carry a large
  // attribution simply because the crop's variance is narrow, without being a problem.
  const supporting = ranked.filter((c) => c.contribution > 0 && Math.abs(c.z) <= 1).slice(0, 2);
  const limiting = ranked
    .filter((c) => Math.abs(c.z) > 1.5)
    .sort((a, b) => Math.abs(b.z) - Math.abs(a.z))[0];

  const unit = (c) => (c.unit ? ` ${c.unit}` : '');

  if (!supporting.length) {
    return limiting
      ? `${name} is a marginal match here — ${limiting.short} (${limiting.value}${unit(limiting)}) is ${limiting.verdict.replace('-', ' ')} for this crop.`
      : `${name} is a marginal match for these conditions.`;
  }

  const why = supporting.map((c) => `${c.short} (${c.value}${unit(c)})`).join(' and ');
  let text = `${name} suits these conditions mainly because your ${why} ${supporting.length > 1 ? 'are' : 'is'} in the range it needs.`;
  if (limiting) {
    text += ` The main concern is ${limiting.short} at ${limiting.value}${unit(limiting)}, which is ${limiting.verdict.replace('-', ' ')} — it normally needs about ${limiting.idealMean}${unit(limiting)}.`;
  }
  return text;
}

function crop(name) {
  return name.charAt(0).toUpperCase() + name.slice(1);
}

function round(v, places) {
  const f = 10 ** places;
  return Math.round(v * f) / f;
}
