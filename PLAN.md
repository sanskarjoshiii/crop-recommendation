# Implementation Plan

Group 16 · FF No. 180 · Explainable AI-based Crop Recommendation System

This document records **what is being built, in what order, and why each technical decision was
made**. Phases 1–3 constitute the mid-semester deliverable; Phase 4 onward is end-semester.

---

## Scope split

| Phase | Deliverable | Review |
|---|---|---|
| 1 | Foundation — DB, auth, detailed farmer profile | Mid-sem |
| 2 | Weather integration + trained model + top-3 + explanations | Mid-sem |
| 3 | Customisation — budget, duration, crop filtering | Mid-sem |
| 4 | Profit & market-price prediction | End-sem |
| 5 | Soil improvement module, history analytics, polish | End-sem |

---

## Decision log

Decisions taken before implementation, with reasoning, so they can be defended in review.

### D1 — Train a model; do not use a rules engine

The synopsis calls for an AI system, and the 22-crop decision boundary over 7 correlated continuous
parameters is not expressible as maintainable hand-written thresholds. A supervised classifier is
trained on the standard 2200-row Crop Recommendation dataset, whose columns match the synopsis
inputs exactly.

### D2 — Gaussian Naive Bayes over XGBoost / Random Forest

Benchmarked on the actual dataset, 5 × stratified 80/20 split, before writing any application code:

| Model | Top-1 | Top-3 |
|---|---|---|
| Gaussian Naive Bayes | **99.41 %** | **100.00 %** |
| k-NN (k=5) | 98.05 % | — |

Three reasons, in increasing order of importance:

1. **Accuracy.** It scores highest, and reaches 100 % top-3 — the interface presents three crops, so
   top-3 is the operative metric.
2. **Operational simplicity.** Training takes ~10 ms, so the model is fitted in-process at server
   boot directly from the CSV. This eliminates the serialised model artefact, the Python runtime, the
   second server process, and the Node↔Python bridge entirely.
3. **Exact explainability.** Naive Bayes is additive in its features, so Shapley values have a
   closed form (see D3). This is the property the project's stated novelty depends on.

The dataset was generated with approximately Gaussian per-crop parameter distributions, which is
precisely the assumption Gaussian Naive Bayes encodes — the model matches the data's structure,
which is why it outperforms the distance- and tree-based alternatives rather than merely matching them.

### D3 — Exact Shapley attribution instead of the SHAP library

Because the log-posterior decomposes additively across features:

```
log P(y | x) = log P(y) + Σᵢ log P(xᵢ | y) − log Z
```

the Shapley value of each feature is available in closed form:

```
φᵢ = log P(xᵢ | y) − E[ log P(Xᵢ | y) ]
```

The expectation term is estimated once at fit time by averaging each feature's log-likelihood over
the training rows, and cached per (crop, feature).

The SHAP library is required for tree ensembles because they are non-additive and their attributions
must be approximated by sampling coalitions. Additive models need no such approximation. The
attributions here are exact and provably sum to the model's total log-evidence for the crop — a
stronger explainability guarantee than the original plan, obtained without the dependency.

**Validation:** a test asserts `Σφᵢ + baseline == total score` to within floating-point tolerance.

### D4 — Open-Meteo, not OpenWeatherMap

Open-Meteo requires **no API key**. This removes a credential that would otherwise need to be
provisioned, kept out of version control, and could rate-limit or expire during a live demonstration.
Both required endpoints — ERA5 historical archive and 16-day forecast — are free and keyless.

### D5 — Season aggregates, not instantaneous weather  ⚠️ critical

The dataset's `temperature`, `humidity` and `rainfall` columns are **growing-season aggregates**.
`rainfall` in particular ranges over roughly 20–300 mm and represents *accumulated* precipitation.
Today's reading for that field would be near 0 mm on most days.

Feeding live instantaneous weather into the classifier is therefore a **train/serve distribution
mismatch** that degrades predictions while still returning confident-looking output. It is the
single most common defect in projects of this type.

Accordingly the model is fed values derived from the **ERA5 archive over the preceding 12 months** at
the user's exact coordinates:

| Model input | Derivation |
|---|---|
| `temperature` | mean of daily mean temperature |
| `humidity` | mean of daily mean relative humidity |
| `rainfall` | annual total ÷ 12 → **mean monthly** rainfall |

**The rainfall unit was determined empirically, not assumed.** The first implementation used the
annual total and the verification script (`npm run check:weather`) immediately flagged four of five
test locations as outside the training range — Thrissur at 2523 mm against a dataset maximum of
298.6 mm. Inspecting the per-crop distributions settled the question: multiplying each crop's mean
by 12 reproduces the real annual rainfall of its Indian growing regions (rice 236 → 2834 mm/yr,
coconut 176 → 2108, coffee 158 → 1897, cotton 80 → 965, muskmelon 25 → 296). The column is
mean monthly rainfall. After the correction, only genuinely arid Jaisalmer (10.9 mm/month) remains
outside the range — which is correct, not a defect.

The live forecast is displayed to the user as current conditions but is **not** an input to the
classifier. This separation is deliberate and is surfaced in the UI so the distinction is visible.

### D5b — Absolute reliability alongside relative confidence  ⚠️ critical

Naive Bayes returns a normalised posterior, so it *always* names a winner. For conditions unlike
any crop in the training data, the class with the widest variance wins by default and still reports
~100%. This was observed concretely during testing: Thar desert conditions (11 mm/month rainfall)
returned **coffee at 100% confidence**.

Confidence is therefore reported alongside an **absolute** fit measure — the largest deviation of
any parameter from the predicted crop's own distribution, in standard deviations:

| Worst deviation | Level | Behaviour |
|---|---|---|
| ≤ 2 SD | high | shown as a strong match |
| 2 – 3.5 SD | moderate | limiting parameter named |
| > 3.5 SD | low | explicit caution, plus a warning on the result page |

Inputs outside the training envelope are additionally rejected outright at the API boundary rather
than extrapolated.

### D8 — Suitability for constraint ranking is z-based, not probability-based

The posterior on this dataset is extremely peaked: the leading crop typically takes >99% and every
other crop rounds to 0.00%. Using probability as the suitability term in the constraint score
(D-Phase 3) therefore left that term doing nothing, and crops were ranked purely on cost — a bug
caught by inspecting the customisation output, where every feasible crop showed 0.00% suitability.

Suitability is instead derived from the same worst-parameter deviation used for reliability:

```
suitability = 1 / (1 + (maxAbsZ / 2)²)
```

A Lorentzian rather than a linear decay, because a linear `1 − z/6` sends everything beyond 6 SD to
exactly zero, collapsing the ordering precisely when conditions suit nothing well and the ranking
still has to distinguish "poor" from "hopeless". The Lorentzian form never saturates:
0 SD → 1.00, 2 SD → 0.50, 6 SD → 0.10, 24 SD → 0.007.

### D6 — Pure JavaScript ML, no Python at runtime

The required stack is React + Node + MongoDB. Naive Bayes is roughly 120 lines of JavaScript —
fitting per-class means and variances, then scoring. Introducing a Python service to run an
equivalent model would add a process, a port, a failure mode and a deployment step for no accuracy
gain. The offline benchmark in `scripts/` remains available for reproducing the comparison.

**Escape hatch:** should the guide require the literal synopsis stack, the classifier sits behind a
narrow interface (`fit`, `predictTopK`, `explain`). A FastAPI service running XGBoost + SHAP can be
substituted behind that same interface without touching routes, UI or database.

### D7 — Crop economics are curated reference data, not learned

Cost of cultivation, growth duration, typical yield and season for all 22 crops live in
`cropMeta.js` as **indicative reference figures for Indian conditions**, clearly labelled as such.

They are not derived from a dataset, and the application does not present them as measured values.
Phase 4 replaces the price component with real market data; the cost and duration figures remain
curated reference values. Being explicit about this distinction matters more than the numbers
themselves.

---

## Phase 1 — Foundation

**Data model**

- `User` — email, password hash (bcrypt), name, phone, timestamps
- `Profile` — one per user, the detailed location record:
  - Administrative: state, district, taluka/tehsil, village, pincode
  - Geographic: latitude, longitude, altitude, source (`gps` | `geocoded` | `manual`)
  - Agricultural: farm size (acres), irrigation type, soil type, water source, previous crop
- `Prediction` — full audit record: soil inputs, resolved weather, model outputs, attributions,
  constraints applied, timestamp. Enables the history view and supports the review demonstration.

**Auth** — JWT in `Authorization: Bearer`, bcrypt at cost 10, Express middleware guarding all
`/api/profile` and `/api/predict` routes.

**Location capture** — browser geolocation where granted, with Open-Meteo's keyless geocoding for
village/district name lookup, and full manual entry as fallback. Coordinates are mandatory since
every weather query depends on them; administrative fields are for record-keeping and display.

## Phase 2 — Prediction core

**Soil parameters collected** (these four, matching the dataset and the synopsis):

| Parameter | Unit | Valid range | Notes |
|---|---|---|---|
| Nitrogen (N) | kg/ha | 0–140 | from soil health card |
| Phosphorus (P) | kg/ha | 5–145 | from soil health card |
| Potassium (K) | kg/ha | 5–205 | from soil health card |
| pH | — | 3.5–10 | from soil health card |

Ranges are validated server-side against the observed dataset envelope. Out-of-range input is
rejected with a clear message rather than silently extrapolated — the model has no support outside
the training distribution and should not pretend otherwise.

Obtaining these values is the user's responsibility (soil health card or lab test), as specified.
The UI states this and shows the expected unit for each field.

**Pipeline**

```
profile.coords ──► weather service ──► { temperature, humidity, rainfall }
soil form ─────────────────────────────► { N, P, K, ph }
                                            │
                                            ▼
                                   GaussianNB.predictTopK(3)
                                            │
                        ┌───────────────────┴───────────────────┐
                        ▼                                       ▼
              top-3 crops + confidence              per-feature exact attributions
```

**Confidence** is the normalised posterior (softmax over class log-scores), presented as a
percentage per crop.

**Explanation output** per crop: each of the 7 features with its value, its signed contribution, and
a plain-language reading ("your potassium is well above what this crop needs"). Rendered as a
diverging bar chart, positive contributions to one side and negative to the other.

## Phase 3 — Customisation

After the top-3 are shown, the user applies constraints:

- **Budget** — ₹ per acre available
- **Growth duration** — maximum acceptable days to harvest
- **Crop preference** — optionally restrict to a chosen subset

The engine then scores **all 22 crops**, not only the original three, on:

```
final = w₁ · model_confidence  +  w₂ · budget_fit  +  w₃ · duration_fit
```

Crops violating a hard constraint are shown separately as infeasible **with the reason stated**,
rather than hidden — a farmer learning that a crop is excluded solely on duration is receiving
useful information.

This is why the constraint engine re-ranks the full set: the agronomically third-best crop may be the
best available choice once capital and time are accounted for, and that is exactly the decision
support the system exists to provide.

## Phase 4 — Profit prediction *(end-semester)*

Deferred pending the market-price data source. Architecturally: `expected_profit =
(yield × price) − cost_of_cultivation`, with price obtained from market data (Agmarknet or
equivalent) and the model extended to predict realised yield from soil and weather rather than
assuming the reference figure.

## Phase 5 — Soil improvement *(partially mid-sem)*

The attributions from Phase 2 already identify which parameters are holding a crop back — a large
negative φ for potassium on the top crop is precisely an actionable finding. Mid-sem ships this
basic form. End-sem adds quantified amendment recommendations (quantity of urea / DAP / MOP per
acre, and lime or gypsum for pH correction).

---

## Verification

- Model accuracy is measured on a held-out split and printed at every server boot.
- `npm run eval` reproduces the full cross-validated comparison independently.
- An assertion verifies attributions sum to the model score, confirming explanation correctness.
- Weather derivation is checked against known coordinates with known seasonal rainfall.

---

## Honest limitations

To be stated in the report rather than discovered by an examiner:

1. The dataset is **synthetically generated**, not field-collected. High accuracy reflects clean
   class separation in the data and will not transfer unchanged to real soil samples.
2. **22 crops** are covered; regionally important crops outside this set cannot be recommended.
3. Soil values are **user-supplied**; the system cannot detect an incorrect or stale soil test.
4. Economic figures are **indicative reference values**, not live market data (see D7).
5. ERA5 archive data describes the **past twelve months**, used as a proxy for the coming season. It
   does not anticipate an anomalous monsoon.
