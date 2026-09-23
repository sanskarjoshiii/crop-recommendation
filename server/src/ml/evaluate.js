import { pathToFileURL } from 'node:url';
import { loadDataset, stratifiedSplit, FEATURES } from './dataset.js';
import { GaussianNB } from './gaussianNB.js';

/**
 * Measures top-1 and top-3 accuracy on a held-out split.
 * Called at server boot so the model's performance is always verifiable.
 */
export function evaluate(rows, { testFraction = 0.2, seed = 42 } = {}) {
  const { train, test } = stratifiedSplit(rows, testFraction, seed);
  const model = new GaussianNB().fit(train);

  let top1 = 0;
  let top3 = 0;
  for (const r of test) {
    const ranked = model.predictTopK(r.x, 3);
    if (ranked[0].crop === r.y) top1++;
    if (ranked.some((c) => c.crop === r.y)) top3++;
  }

  return {
    trainSize: train.length,
    testSize: test.length,
    top1: top1 / test.length,
    top3: top3 / test.length,
  };
}

/** Repeated stratified evaluation — the figure reported in README and PLAN. */
export function crossValidate(rows, runs = 5) {
  const results = [];
  for (let seed = 0; seed < runs; seed++) {
    results.push(evaluate(rows, { seed }));
  }
  return {
    runs,
    top1: results.reduce((a, r) => a + r.top1, 0) / runs,
    top3: results.reduce((a, r) => a + r.top3, 0) / runs,
    perRun: results,
  };
}

// `npm run eval` — standalone verification, independent of the server.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const rows = loadDataset();
  const classes = new Set(rows.map((r) => r.y));

  console.log('\n  Explainable AI-based Crop Recommendation System');
  console.log('  Model evaluation — Gaussian Naive Bayes\n');
  console.log(`  Dataset   : ${rows.length} samples, ${classes.size} crops`);
  console.log(`  Features  : ${FEATURES.join(', ')}\n`);

  const cv = crossValidate(rows, 5);
  console.log(`  ${cv.runs} x stratified 80/20 split`);
  console.log(`  Top-1 accuracy : ${(cv.top1 * 100).toFixed(2)}%`);
  console.log(`  Top-3 accuracy : ${(cv.top3 * 100).toFixed(2)}%\n`);

  // Attribution correctness: baseline + Σφᵢ must equal the model score.
  const model = new GaussianNB().fit(rows);
  let worst = 0;
  for (const r of rows.slice(0, 200)) {
    const v = model.verifyAttribution(r.x, r.y);
    worst = Math.max(worst, Math.abs(v.summed - v.score));
  }
  console.log(`  Attribution check : exact to ${worst.toExponential(2)} over 200 samples`);
  console.log('  (baseline + sum of Shapley values === model score)\n');
}
