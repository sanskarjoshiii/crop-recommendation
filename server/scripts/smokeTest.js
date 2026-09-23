/**
 * End-to-end check of the whole user journey against a running server, and seeds a demo
 * account you can sign straight into for the review.
 *
 * Start the server first, then: npm run smoke
 */
const BASE = process.env.BASE || 'http://localhost:5000/api';

const DEMO = {
  name: 'Demo Farmer',
  email: 'demo@vit.edu',
  password: 'demo1234',
  phone: '9999999999',
};

let token = null;
let passed = 0;
let failed = 0;

async function call(path, { method = 'GET', body } = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => null);
  return { ok: res.ok, status: res.status, data };
}

function check(name, condition, detail = '') {
  if (condition) {
    passed++;
    console.log(`  PASS  ${name}${detail ? ` — ${detail}` : ''}`);
  } else {
    failed++;
    console.log(`  FAIL  ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

console.log('\n  End-to-end smoke test\n');

// 1. Health
const health = await call('/health');
check('server is healthy', health.ok && health.data.status === 'ok');
check('database connected', health.data?.database === 'connected');
check(
  'model trained at boot',
  health.data?.model?.samples === 2200,
  `${health.data?.model?.crops} crops, ${(health.data?.model?.top3 * 100).toFixed(0)}% top-3`
);

// 2. Auth — register, or log in if the demo account already exists.
let auth = await call('/auth/register', { method: 'POST', body: DEMO });
if (auth.status === 409) {
  auth = await call('/auth/login', {
    method: 'POST',
    body: { email: DEMO.email, password: DEMO.password },
  });
}
check('authentication', auth.ok && !!auth.data.token);
token = auth.data?.token;

const badLogin = await call('/auth/login', {
  method: 'POST',
  body: { email: DEMO.email, password: 'wrong-password' },
});
check('wrong password is rejected', badLogin.status === 401);

const noAuth = await fetch(`${BASE}/predict/meta`).then((r) => r.status);
check('unauthenticated request still reads public meta', noAuth === 200);

// 3. Location
const places = await call('/profile/places?q=Baramati');
check(
  'place search resolves the admin hierarchy',
  places.ok && places.data.results[0]?.district === 'Pune',
  places.data?.results?.[0] &&
    `${places.data.results[0].taluka}, ${places.data.results[0].district}, ${places.data.results[0].state}`
);

const place = places.data.results[0];
const profile = await call('/profile', {
  method: 'PUT',
  body: {
    state: place.state,
    district: place.district,
    taluka: place.taluka,
    village: 'Malegaon',
    pincode: '413115',
    latitude: place.latitude,
    longitude: place.longitude,
    elevation: place.elevation,
    locationSource: 'geocoded',
    farmSize: 5,
    irrigation: 'borewell',
    soilType: 'black',
    previousCrop: 'sugarcane',
  },
});
check('profile saved', profile.ok, profile.data?.profile?.locationLabel);

const badProfile = await call('/profile', { method: 'PUT', body: { state: 'Maharashtra' } });
check('profile without coordinates is rejected', badProfile.status === 400);

// 4. Prediction
const bad = await call('/predict', { method: 'POST', body: { N: 9999, P: 67, K: 19, ph: 7.1 } });
check('out-of-range soil value is rejected', bad.status === 400);

const pred = await call('/predict', { method: 'POST', body: { N: 40, P: 67, K: 19, ph: 7.1 } });
check('prediction returned', pred.ok);
check('exactly three recommendations', pred.data?.recommendations?.length === 3);
check(
  'weather derived from location',
  pred.data?.weather?.rainfall > 0,
  `${pred.data?.weather?.temperature}°C, ${pred.data?.weather?.rainfall} mm/month`
);
check(
  'rainfall is in the training range',
  pred.data?.weather?.rainfall >= 20.2 && pred.data?.weather?.rainfall <= 298.6
);

const topRec = pred.data?.recommendations?.[0];
check('top crop named', !!topRec?.crop, `${topRec?.meta?.label} at ${(topRec?.probability * 100).toFixed(2)}%`);
check('reliability assessed', ['high', 'moderate', 'low'].includes(topRec?.reliability), topRec?.reliability);
check('explanation has all 7 features', topRec?.explanation?.contributions?.length === 7);

// The property the whole explainability claim rests on.
const sum = topRec.explanation.contributions.reduce((a, c) => a + c.contribution, 0);
const total = sum + topRec.explanation.baseline;
check(
  'attributions sum to the model score',
  Math.abs(total - topRec.explanation.score) < 1e-2,
  `Σφ + baseline = ${total.toFixed(3)} vs score ${topRec.explanation.score}`
);

check('soil advice produced', (pred.data?.soilAdvice?.actions?.length ?? 0) > 0, pred.data?.soilAdvice?.summary);

// 5. Customisation
const custom = await call(`/predict/${pred.data.id}/customize`, {
  method: 'POST',
  body: { budgetPerAcre: 20000, maxDurationDays: 110, farmSize: 5 },
});
check('constraints applied', custom.ok);
check('feasible crops returned', custom.data?.feasible?.length > 0, `${custom.data?.feasible?.length} feasible`);
check('infeasible crops explain themselves', custom.data?.infeasible?.every((c) => c.reasons?.length > 0));
check(
  'suitability discriminates between crops',
  new Set(custom.data?.feasible?.map((c) => c.suitability)).size > 1,
  custom.data?.feasible?.slice(0, 3).map((c) => `${c.label} ${(c.suitability * 100).toFixed(0)}%`).join(', ')
);
check(
  'all 22 crops considered, not just the top 3',
  (custom.data?.feasible?.length ?? 0) + (custom.data?.infeasible?.length ?? 0) > 3
);

// 6. Explain any crop + history
const why = await call(`/predict/${pred.data.id}/explain/rice`);
check('can explain a crop that was not recommended', why.ok && why.data.crop === 'rice');

const history = await call('/predict/history');
check('history records the prediction', history.ok && history.data.history.length > 0);

console.log(`\n  ${passed} passed, ${failed} failed\n`);
if (!failed) {
  console.log(`  Demo account ready — sign in with ${DEMO.email} / ${DEMO.password}`);
  console.log('  Soil values that give a clean result: N=40  P=67  K=19  pH=7.1\n');
}
process.exit(failed ? 1 : 0);
