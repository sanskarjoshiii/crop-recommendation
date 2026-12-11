# Explainable AI-based Crop Recommendation System

**Using Soil Analysis and Weather Forecasting**

Department of CSE-AIML · Academic Year 2026-27 · Semester 3 · **Group No. 16** · FF No. 180

| Roll No. | G.R. No. | Name |
|---|---|---|
| 56 | 1251030115 | Nikhil Wankhade |
| 58 | 1251030159 | Swaraj Wankhade |
| 67 | 1251030470 | Karan Zalate |
| 69 | 1251030445 | Shreyash Borse |

**Internal Guide:** Prof. Sonal Fatangare

---

## 1. Overview

Choosing what to sow is a decision that depends on soil chemistry, local climate, water availability,
capital on hand and time until harvest. Farmers usually resolve it from experience alone.

This system turns that decision into a data-driven one. A user enters their **soil test values**
(N, P, K, pH) and their **precise location**. The system automatically derives the agro-climatic
conditions for that exact coordinate from a weather service, runs a trained classifier over all seven
parameters, and returns the **top three suitable crops** — each one accompanied by an explanation of
*why* it was recommended, expressed as the individual contribution of every input parameter.

The recommendation is then **customisable**: the user constrains the result by available budget and
acceptable growth duration, and the system re-ranks the feasible crops against those constraints.

What distinguishes this from a conventional crop classifier:

- **Weather is never typed in by hand.** It is derived from the user's coordinates.
- **Every prediction is explained**, using exact per-feature attributions rather than a black-box score.
- **Economic and temporal constraints are first-class inputs**, not an afterthought.
- **Soil improvement guidance** is produced from the same attributions that drive the recommendation.

---

## 2. Architecture

```
          React (Vite) ── client/
                │  REST + JWT
                ▼
          Node.js / Express ── server/
                ├── Auth + detailed farmer profile
                ├── Weather service  ──►  Open-Meteo  (no API key)
                │                          ├─ ERA5 archive → season normals
                │                          └─ Forecast    → current conditions
                ├── ML engine (pure JS, trains at boot)
                │     Gaussian Naive Bayes over 2200 samples / 22 crops
                │     └─ exact additive Shapley attributions
                └── Economics engine → budget & duration re-ranking
                │
                ▼
          MongoDB  (users, profiles, prediction history)
```

There is **no Python process at runtime.** The model is trained in-process from the bundled CSV every
time the server starts (~10 ms), so there is no serialised model file to version, ship or load.

---

## 3. The model

### Dataset
The standard **Crop Recommendation dataset** — 2200 samples, perfectly balanced across **22 crops**
(100 each). Its seven feature columns correspond exactly to the parameters named in the project
synopsis: `N, P, K, temperature, humidity, ph, rainfall`.

Bundled at [`server/src/data/Crop_recommendation.csv`](server/src/data/Crop_recommendation.csv).

### Algorithm: Gaussian Naive Bayes

Measured on this dataset, 5 × stratified 80/20 split:

| Model | Top-1 accuracy | Top-3 accuracy |
|---|---|---|
| **Gaussian Naive Bayes** | **99.41 %** | **100.00 %** |
| k-Nearest Neighbours (k=5) | 98.05 % | — |

Top-3 accuracy is the figure that matters here, because the interface presents three candidates.

### Why this model rather than XGBoost + SHAP

Beyond simply scoring higher, Naive Bayes is **additive in its features**:

```
log P(crop | x)  =  log P(crop)  +  Σᵢ log P(xᵢ | crop)  −  log Z
```

For any additive model the Shapley value of feature *i* has a closed form:

```
φᵢ  =  log P(xᵢ | crop)  −  E[ log P(Xᵢ | crop) ]
```

This is the key property the project relies on. The SHAP library exists because tree ensembles are
*not* additive, so their attributions must be approximated by sampling. Here the attributions are
**computed exactly, analytically, in closed form** — no approximation, no sampling, no Python.

A statement such as *"rainfall of 210 mm contributed +3.1 toward rice, while your pH of 5.2
contributed −0.8"* is therefore mathematically exact, and the contributions provably sum to the
model's total log-evidence for that crop.

### Knowing when the model should not be trusted

Softmax confidence is **relative** — it reports which of the 22 crops fits best, never whether any
of them fits at all. Testing against real locations exposed the consequence: for Thar desert
conditions (11 mm/month), the system returned **coffee at 100% confidence**, because coffee has the
widest tolerance across all seven features and therefore wins by default when nothing genuinely
matches.

Every recommendation is therefore accompanied by an **absolute** fit assessment, measuring each
parameter's distance from that crop's own learned distribution in standard deviations:

| Worst deviation | Verdict | Shown as |
|---|---|---|
| ≤ 2 SD | Strong match | green |
| 2 – 3.5 SD | Partial match | amber, with the limiting parameter named |
| > 3.5 SD | Weak match | red, with an explicit caution |

So the desert case now still answers coffee, but states plainly that rainfall is 5.8 standard
deviations below coffee's requirement and the recommendation should not be relied on. A crop cannot
be genuinely suitable if one of its requirements is missed by several standard deviations, however
high its relative confidence.

---

## 4. Handling the weather correctly

The dataset's `temperature`, `humidity` and `rainfall` columns are **growing-season aggregates** —
not instantaneous readings. Passing today's temperature and today's rainfall into the model is a
distribution mismatch that silently degrades every prediction.

This system instead queries the **Open-Meteo ERA5 archive** for the twelve months preceding the
request, at the user's exact coordinates, and derives:

- `temperature` → mean daily temperature (°C)
- `humidity` → mean daily relative humidity (%)
- `rainfall` → **mean monthly** rainfall (mm/month) = annual total ÷ 12

The unit of that last field was not assumed — it was established from the data. The column's
values span only 20–300, far below any Indian annual total, so it cannot be an annual figure.
Multiplying each crop's mean by 12 reproduces the real annual rainfall of that crop's Indian
growing regions almost exactly:

| Crop | Dataset mean | × 12 | Real annual rainfall where it is grown |
|---|---|---|---|
| Rice | 236 mm | 2834 mm | Kerala / Assam / W. Bengal, ~2000–3000 mm |
| Coconut | 176 mm | 2108 mm | Coastal Kerala, ~2000–2500 mm |
| Coffee | 158 mm | 1897 mm | Coorg / Chikmagalur, ~1500–2500 mm |
| Cotton | 80 mm | 965 mm | Vidarbha / Gujarat, ~800–1000 mm |
| Muskmelon | 25 mm | 296 mm | Arid zones |

Passing an annual total here instead would have been roughly 12× out of range and would have
silently broken every prediction. The 7-day forecast is fetched separately and shown to the user
as present conditions, but is deliberately **not** fed to the classifier.

Both Open-Meteo endpoints are free and require **no API key**, so there is no credential to
provision, expire or leak.

---

## 5. Running it

**Prerequisites:** Node.js 18+, MongoDB running on `localhost:27017`.

```bash
# Backend
cd server
npm install
cp .env.example .env
npm run dev            # http://localhost:5000

# Frontend, in a second terminal
cd client
npm install
npm run dev            # http://localhost:5173
```

On boot the server prints its measured hold-out accuracy, so the model's performance is verifiable
at any time without a separate evaluation step.

**If you see `EADDRINUSE: address already in use :::5000`**, a previous server is still running.
Free the port and start again:

```bash
cd server
npm run stop        # stops whatever is listening on the API port
npm run dev
```

Or run this copy elsewhere: `$env:PORT=5001; npm run dev` (PowerShell).

### Verification

Scripts, each checking something that can actually break:

```bash
cd server
npm run eval            # cross-validated accuracy + attribution-exactness proof
npm run check:weather   # confirms derived climate lands inside the training distribution
npm run check:predict   # 17 real districts, plus rain outlook, forecast, C3S reader and Maharashtra region checks
npm run smoke           # full user journey against a running server
npm run samples         # regenerates the verified sample data below
```

`npm run smoke` also seeds a demo account — sign in with `demo@vit.edu` / `demo1234`.

### Sample test data

Set the farm location in the profile, then enter the soil values. Each case below was produced
by taking the target crop's own soil requirements and pairing them with a location whose real
ERA5 climate matches — then verified against the live model. Regenerate with `npm run samples`.

| Location | Coordinates | Soil (N · P · K · pH) | Expected result |
|---|---|---|---|
| Guwahati, Assam | 26.1844, 91.7458 | 80 · 48 · 40 · 6.4 | **Rice** 93.2% · high · 0.69 SD |
| Nashik, Maharashtra | 19.99727, 73.79096 | 78 · 48 · 20 · 6.2 | **Maize** 100% · high · 0.86 SD |
| Ludhiana, Punjab | 30.91204, 75.85379 | 19 · 68 · 19 · 6.9 | **Lentil** 99.99% · high · 0.62 SD |
| Vijayawada, Andhra Pradesh | 16.50745, 80.6466 | 40 · 67 · 19 · 7.1 | **Black Gram** 99.9% · high · 1.15 SD |
| Bhavnagar, Gujarat | 21.76287, 72.15331 | 21 · 68 · 20 · 5.8 | **Pigeon Peas** 98.9% · high · 1.84 SD |
| Baramati, Maharashtra | 18.15174, 74.57767 | 21 · 48 · 20 · 6.8 | **Moth Beans** 99.3% · high · 1.25 SD |
| Coimbatore, Tamil Nadu | 11.00555, 76.96612 | 100 · 82 · 50 · 6.0 | **Banana** 100% · **low** · 3.62 SD |

The Coimbatore case is included deliberately: it returns banana at 100% confidence while
*also* reporting low reliability, which is exactly the distinction described in section 3 —
relative confidence is not evidence of absolute suitability. It is also the most expensive
crop in the set (₹90,000/acre, 300 days), so it doubles as a test of the budget and duration
constraints.

`check:weather` is the one that earns its keep — it caught the rainfall unit error described in
section 4 before it could reach a single prediction.

---

### What the farmer sees

The app has one kind of user: the farmer. Every plan shows

1. **Best 3 for your farm** — the three best crops that are safe this season.
2. **Also good** — up to three more safe crops with a good match (55% or more).
3. **Risky this season** — up to three crops usually grown here (the region's main crops, then
   the normal-year top 8) that this season makes risky, with the reason in numbers ("the rain
   forecast lowers its match from 77% to 41%") and a Plan B where there is one.

### Crops and Maharashtra regions

33 crops: the dataset's 22 plus 11 major Maharashtra crops it lacks — soybean, rabi jowar, bajra,
wheat, ragi, groundnut, sunflower, onion, turmeric, sugarcane (an Annual crop, offered in every
season) and cashew. Their climate and soil needs and fertiliser doses are their own; for the
optional soil-test N-P-K comparison they borrow the closest dataset crop's profile.

Farms in Maharashtra are placed in one of six regions — Konkan, North Maharashtra, Western
Maharashtra, Marathwada, West and East Vidarbha — by district name (old and new names), or the
nearest district headquarters. A **Grown locally** factor (main crop 100%, grown 90%, rarely
grown 60%, weight 0.5) joins the same log-sum, so the explanation stays exact. Other states get no
such factor. Region crop lists are in `server/src/data/maharashtra.js`; check them against the
district agriculture plans.

### Season rain outlook

Each plan is scored against the coming season's rain, not a normal year, when there is a clear
signal:

1. The **Copernicus C3S multi-system forecast** (ECMWF, Météo-France, DWD, CMCC, UK Met Office,
   NCEP; up to 20 runs each so every model counts equally), when the monthly job has run.
2. Otherwise the **ECMWF SEAS5 forecast** (51 runs, via Open-Meteo, no key).
3. Either way it is used only when it is at least 10% away from normal and at least 65% of runs
   agree; otherwise a normal year, and the card says why (dry season, beyond the forecast horizon,
   no clear signal).

Every crop is tagged **Safe choice / Only if rain comes / Risky / Suffers in heavy rain** from stress
tests 20% drier and wetter than its basis, and risky crops get a Plan B.

#### Monthly C3S job

C3S publishes on the 13th of each month. Once:

1. Make a free account at https://cds.climate.copernicus.eu, accept the licence on the
   "Seasonal forecast anomalies on single levels" dataset page, and put your personal access
   token in `.env` as `CDS_API_KEY=`.
2. From `server/`: `py -3 -m venv forecast/.venv` then
   `forecast/.venv/Scripts/pip install -r forecast/requirements.txt` (Linux/macOS: `python3`,
   `forecast/.venv/bin/pip`).

Then every month (e.g. Windows Task Scheduler or cron on the 14th):

```bash
npm run forecast        # writes server/.cache/c3s-forecast.json; the API picks it up without a restart
```

A file older than 45 days is ignored, so a missed month falls back to Open-Meteo rather than
advising on an old forecast.

### Rain alerts

Farmers opt in on **My farm** (SMS or WhatsApp, explicit consent, one tap to withdraw, which erases
the number). Run the monthly job after the forecast updates (after `npm run forecast`):

```bash
npm run alerts -- --dry-run   # who would get what
npm run alerts                # send (each farmer once per season and direction)
```

With the default `ALERT_PROVIDER=log` nothing leaves the server. See `.env.example` for Twilio.

### Offline

The built app (`npm run build`, test with `npm run preview` on port 4173) installs to the home screen
and opens saved plans and history without a connection. The cached copy is cleared on sign-in and
sign-out.

---

## 6. Project layout

```
server/
  src/
    data/Crop_recommendation.csv   dataset (2200 × 22 crops)
    data/cropMeta.js               per-crop economics: cost, duration, yield, season
    data/cropRequirements.js       climate / soil needs and fertiliser doses of the 33 crops
    data/maharashtra.js            six Maharashtra regions, district lookup, local crop lists
    ml/dataset.js                  CSV loading + stratified splitting
    ml/gaussianNB.js               classifier: fit / predict / explain / assess
    ml/model.js                    trains once at server boot
    ml/evaluate.js                 accuracy harness
    services/weather.js            Open-Meteo archive + forecast
    services/seasonalForecast.js   C3S forecast file reader, else ECMWF SEAS5 via Open-Meteo
    services/notify.js             rain alert text (EN/HI/MR) and SMS/WhatsApp provider
    ml/seasonOutlook.js            season ranking, Safe/Risky tags, Plan B
    services/economics.js          budget & duration feasibility ranking
    services/soilAdvice.js         soil improvement from attributions
    models/                        Mongoose schemas
    routes/                        auth, profile, predict
  forecast/fetch_c3s.py            monthly C3S download (Python: cdsapi, h5py, numpy)
  scripts/                         eval, checks, smoke test, forecast + sendAlerts (monthly jobs)
client/
  public/                          manifest, icons, service worker (sw.js)
  src/pages/                       Login, Profile, Predict, History, SavedResult, Market
  src/components/                  Result, SeasonOutlook, HarvestReport, AccountSettings
```

---

## 7. Status

**All phases complete** — `npm run smoke` 46/46, `npm run check:predict` 16/17 real districts (Indore misses: soybean is #4 at 95%, behind jowar, cotton and pomegranate within 2.5 points) and 32/32 outlook, forecast, C3S and region checks.

| Feature | State |
|---|---|
| Registration, login, JWT sessions | done |
| Farm setup — GPS / village search, water source, soil type (tap choices) | done |
| **Real-world accuracy fix** — crops scored on ICAR/FAO requirements over their own season, from 3-year ERA5 monthly normals, irrigation-aware | done |
| Soil Health Card input as Low / Medium / High or kg/ha; works with no soil test | done |
| Top-3 with match %, plain-language reasons, exact factor attributions | done |
| Season filter — Kharif / Rabi / Zaid / Orchard | done |
| **Phase 4** — mandi prices (live Agmarknet via data.gov.in, MSP fallback), yield & profit per acre, profit-weighted ranking | done |
| **Phase 5** — fertiliser in bags (soil-test-adjusted RDF, DAP N-credit), lime/gypsum by soil, organic advice | done |
| History with analytics, reopen and delete; printable report | done |
| Landing page, new olive/sun theme, English / Hindi / Marathi | done |
| Season rain outlook (Copernicus C3S, else ECMWF SEAS5), Safe / Risky tags, Plan B | done |
| Best 3 / Also good / Risky this season | done |
| 11 Maharashtra crops; region-aware advice for Maharashtra farms | done |
| Post-harvest reports from farmers | done |
| Opt-in rain alerts (SMS / WhatsApp) with recorded consent; account deletion | done |
| Installable, offline-readable web app | done |

### Why the climate model changed

The Kaggle dataset's temperature / humidity / rainfall columns are synthetic (chickpea at 17 % humidity,
apple at 23 °C). Trained on them, the classifier recommended coffee for Pune and Ludhiana. Climate is now
scored against documented crop requirements ([cropRequirements.js](server/src/data/cropRequirements.js))
for each crop's own growing months; the dataset still supplies per-crop N-P-K profiles. The match is
`exp(Σ wᵢ·log sᵢ)`, so every factor's contribution is exact and they sum to the result.

### Optional live prices

Set `DATA_GOV_API_KEY` in `server/.env` (free key from data.gov.in). Without it, MSP / reference prices are used.
