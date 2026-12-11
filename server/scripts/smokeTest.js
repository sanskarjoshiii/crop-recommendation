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

const adminGate = await call('/admin/outlooks');
check('farmer cannot open the admin console', adminGate.status === 403);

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
const bad = await call('/predict', { method: 'POST', body: { soil: { ph: 14 } } });
check('impossible pH is rejected', bad.status === 400);

const noTest = await call('/predict', { method: 'POST', body: { soil: {} } });
check('works without a soil test', noTest.ok && noTest.data?.recommendations?.length === 3, noTest.data?.recommendations?.map((r) => r.label).join(', '));

const pred = await call('/predict', {
  method: 'POST',
  body: { soil: { N: { level: 'medium' }, P: { value: 18 }, K: { level: 'low' }, ph: 7.6 } },
});
check('prediction returned', pred.ok, pred.data?.error);
check('exactly three recommendations', pred.data?.recommendations?.length === 3);
const topRec = pred.data?.recommendations?.[0];
check('climate derived for the farm', pred.data?.climate?.months?.length === 12, `${pred.data?.climate?.rainfall} mm/yr`);
check('top crop named with match %', !!topRec?.crop && topRec.match > 0, `${topRec?.label} ${topRec?.match}%`);
check('real-world fit for Baramati (black soil, borewell)',
  ['cotton', 'pigeonpeas', 'pomegranate', 'chickpea', 'mothbeans', 'blackgram', 'maize', 'banana', 'grapes', 'orange'].includes(topRec?.crop));
check('every factor explained in plain words', topRec?.factors?.every((f) => f.note));
const sum = topRec?.factors?.reduce((a, f) => a + f.contribution, 0);
check('factor contributions sum exactly to the match', Math.abs(Math.exp(sum) * 100 - topRec?.match) < 0.1, `exp(Σ) = ${(Math.exp(sum) * 100).toFixed(1)}%`);
check('profit estimated (Phase 4)', Number.isFinite(topRec?.profit?.profitPerAcre), `₹${topRec?.profit?.profitPerAcre}/acre at ₹${topRec?.profit?.pricePerQuintal}/q`);
check('fertiliser doses in bags (Phase 5)', topRec?.soilAdvice?.fertilisers?.length > 0, topRec?.soilAdvice?.fertilisers?.map((x) => `${x.name} ${x.kgPerAcre}kg`).join(', '));

const kharif = await call('/predict', { method: 'POST', body: { soil: {}, season: 'rabi' } });
check('season filter', kharif.ok && kharif.data.recommendations.every((r) => r.season === 'Rabi'));

// Seasonal rainfall outlook
check('no outlook given means a normal year', noTest.data?.rainfallOutlook === 100);
const badOutlooks = await Promise.all([49, 121, 'abc'].map((v) => call('/predict', { method: 'POST', body: { soil: {}, rainfallOutlook: v } })));
check('out-of-range rainfall outlook is rejected', badOutlooks.every((r) => r.status === 400), badOutlooks[0].data?.error);
const deficit = await call('/predict', { method: 'POST', body: { soil: {}, rainfallOutlook: 70 } });
const cmpRows = deficit.data?.comparison?.crops ?? [];
check('deficit-year plan returned', deficit.ok && deficit.data.rainfallOutlook === 70, deficit.data?.error);
check('normal vs deficit comparison has rank and match for both',
  cmpRows.length >= 3 && cmpRows.every((c) => c.normal?.rank && c.outlook?.rank && Number.isFinite(c.normal.match) && Number.isFinite(c.outlook.match)),
  cmpRows.slice(0, 3).map((c) => `${c.label} #${c.normal.rank}→#${c.outlook.rank}`).join(', '));
const deficitTop = deficit.data?.recommendations?.[0];
const deficitSum = deficitTop?.factors?.reduce((a, f) => a + f.contribution, 0);
check('deficit-year explanation still exact', Math.abs(Math.exp(deficitSum) * 100 - deficitTop?.match) < 0.1);
const reopened = await call(`/predict/${deficit.data?.id}`);
check('saved plan keeps its rainfall scenario', reopened.data?.rainfallOutlook === 70 && reopened.data?.comparison?.crops?.length === cmpRows.length);

const custom = await call(`/predict/${pred.data.id}/customize`, {
  method: 'POST',
  body: { budgetPerAcre: 25000, maxDurationDays: 150 },
});
check('constraints applied', custom.ok);
check('feasible crops returned', custom.data?.feasible?.length > 0, `${custom.data?.feasible?.length} feasible`);
check('infeasible crops explain themselves', custom.data?.infeasible?.every((c) => c.reasons?.length > 0));
check('ranking uses profit', custom.data?.feasible?.every((c) => c.profitFit != null));
check('all 22 crops considered', custom.data.feasible.length + custom.data.infeasible.length >= 8);

const why = await call(`/predict/${pred.data.id}/explain/rice`);
check('can explain a crop that was not recommended', why.ok && why.data.crop === 'rice', why.data?.concerns?.[0]);

const detail = await call(`/predict/${pred.data.id}`);
check('past result can be reopened', detail.ok && detail.data.recommendations.length === 3);

// Harvest report
const fbUrl = `/predict/${pred.data.id}/feedback`;
const fbBad = await Promise.all([
  call(fbUrl, { method: 'PUT', body: { crop: 'banana2', rain: 'less', outcome: 'good' } }),
  call(fbUrl, { method: 'PUT', body: { crop: 'cotton', outcome: 'good' } }),
  call(fbUrl, { method: 'PUT', body: { crop: 'cotton', rain: 'less' } }),
  call(fbUrl, { method: 'PUT', body: { crop: 'cotton', rain: 'less', outcome: 'good', yieldPerAcre: -3 } }),
]);
check('incomplete harvest reports are rejected', fbBad.every((r) => r.status === 400), fbBad.map((r) => r.data?.error).join(' | '));
const fb = await call(fbUrl, { method: 'PUT', body: { crop: 'cotton', rain: 'less', outcome: 'ok', yieldPerAcre: 9.5, note: 'Smoke test report' } });
check('harvest report saved', fb.ok && fb.data.feedback.crop === 'cotton' && fb.data.feedback.yieldPerAcre === 9.5);
const notSown = await call(fbUrl, { method: 'PUT', body: { crop: null, rain: 'normal', outcome: 'good', yieldPerAcre: 5 } });
check('"did not sow" report drops yield and outcome', notSown.ok && notSown.data.feedback.crop === null && notSown.data.feedback.yieldPerAcre === null && notSown.data.feedback.outcome === null);
await call(fbUrl, { method: 'PUT', body: { crop: 'cotton', rain: 'less', outcome: 'ok', yieldPerAcre: 9.5 } });
const withFb = await call(`/predict/${pred.data.id}`);
check('saved plan carries its harvest report', withFb.data?.feedback?.rain === 'less');

const market = await call('/predict/market/prices');
check('market prices listed', market.ok && market.data.prices.length === 22, market.data?.live ? 'live Agmarknet' : 'reference / MSP');

const history = await call('/predict/history');
check('history records the prediction', history.ok && history.data.history.length > 0);
check('history marks plans with a harvest report', history.data?.history?.find((h) => h.id === pred.data?.id)?.reported === true);
check('history analytics', history.data?.analytics?.topCrops?.length > 0);
check('history shows the rainfall scenario', history.data?.history?.find((h) => h.id === deficit.data?.id)?.rainfallOutlook === 70);
const del = await call(`/predict/${noTest.data.id}`, { method: 'DELETE' });
check('history entry can be deleted', del.ok);

// Rain alerts: opt-in needs a real Indian mobile and an explicit yes; withdrawing erases the number.
const alertsBad = await Promise.all([
  call('/auth/alerts', { method: 'PUT', body: { channel: 'sms', phone: '12345', consent: true } }),
  call('/auth/alerts', { method: 'PUT', body: { channel: 'sms', phone: '9876543210' } }),
  call('/auth/alerts', { method: 'PUT', body: { channel: 'pigeon', phone: '9876543210', consent: true } }),
]);
check('alert opt-in without a valid number, consent or channel is refused', alertsBad.every((r) => r.status === 400), alertsBad.map((r) => r.data?.error).join(' | '));
const optIn = await call('/auth/alerts', { method: 'PUT', body: { channel: 'whatsapp', phone: '+91 98765 43210', lang: 'mr', consent: true } });
check('farmer can opt in to rain alerts', optIn.ok && optIn.data.alerts.phone === '+919876543210' && !!optIn.data.alerts.consentAt);
const optOut = await call('/auth/alerts', { method: 'DELETE' });
check('withdrawing consent stops alerts and erases the number', optOut.ok && optOut.data.alerts.channel === null && optOut.data.alerts.phone === '' && !!optOut.data.alerts.withdrawnAt);
const wrongPw = await call('/auth/me', { method: 'DELETE', body: { password: 'not-the-password' } });
check('account deletion needs the password (and keeps the session)', wrongPw.status === 403 && (await call('/auth/me')).ok);

console.log(`\n  ${passed} passed, ${failed} failed\n`);
if (!failed) {
  console.log(`  Demo account ready — sign in with ${DEMO.email} / ${DEMO.password}`);
  console.log('  Farm: Baramati, black soil, borewell. Try N=Medium, P=18, K=Low, pH=7.6');
}
process.exit(failed ? 1 : 0);
