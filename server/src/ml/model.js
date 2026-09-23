import { loadDataset, featureRanges, FEATURES } from './dataset.js';
import { GaussianNB } from './gaussianNB.js';
import { crossValidate } from './evaluate.js';

/**
 * The model is trained in-process at server start, directly from the bundled CSV.
 * Fitting 2200 rows takes a few milliseconds, so there is no serialised artefact to
 * version, ship or load — and no separate Python service to keep running.
 */

let model = null;
let ranges = null;
let stats = null;

export function initModel({ verbose = true } = {}) {
  const started = Date.now();
  const rows = loadDataset();

  model = new GaussianNB().fit(rows);
  ranges = featureRanges(rows);

  const cv = crossValidate(rows, 5);
  stats = {
    samples: rows.length,
    crops: model.classes.length,
    features: FEATURES,
    top1: cv.top1,
    top3: cv.top3,
    trainedInMs: Date.now() - started,
  };

  if (verbose) {
    console.log(`  Model      : Gaussian Naive Bayes`);
    console.log(`  Trained on : ${stats.samples} samples across ${stats.crops} crops (${stats.trainedInMs} ms)`);
    console.log(`  Accuracy   : ${(stats.top1 * 100).toFixed(2)}% top-1, ${(stats.top3 * 100).toFixed(2)}% top-3`);
  }

  return model;
}

export function getModel() {
  if (!model) throw new Error('Model has not been initialised');
  return model;
}

export function getRanges() {
  if (!ranges) throw new Error('Model has not been initialised');
  return ranges;
}

export function getStats() {
  return stats;
}
