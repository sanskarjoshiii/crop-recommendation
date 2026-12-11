/**
 * Checks the admin console against a running server: role guard, official outlook
 * validation and CRUD, role changes, and that an official outlook reaches a farm's plan.
 *
 * Creates two throwaway accounts (one promoted to admin directly in the database), and
 * deletes them and everything they made at the end. Start the server first, then:
 *   npm run check:admin
 */
import 'dotenv/config';
import crypto from 'node:crypto';
import mongoose from 'mongoose';
import User from '../src/models/User.js';
import Profile from '../src/models/Profile.js';
import Prediction from '../src/models/Prediction.js';
import SeasonOutlook from '../src/models/SeasonOutlook.js';
import ContingencyPlan from '../src/models/ContingencyPlan.js';
import AlertLog from '../src/models/AlertLog.js';

const BASE = process.env.BASE || 'http://localhost:5000/api';
const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/crop_recommend';

let passed = 0;
let failed = 0;
function check(name, ok, detail = '') {
  ok ? passed++ : failed++;
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
}

async function call(token, path, { method = 'GET', body } = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { ok: res.ok, status: res.status, data: await res.json().catch(() => null) };
}

const tag = crypto.randomBytes(4).toString('hex');
const password = crypto.randomBytes(12).toString('base64url');
const accounts = {
  admin: { name: 'Check Admin', email: `check.admin.${tag}@example.test`, password },
  farmer: { name: 'Check Farmer', email: `check.farmer.${tag}@example.test`, password },
};

await mongoose.connect(MONGO_URI);
console.log('\n  Admin console checks\n');

const tokens = {};
const ids = {};
try {
  for (const [k, body] of Object.entries(accounts)) {
    const r = await call(null, '/auth/register', { method: 'POST', body });
    tokens[k] = r.data?.token;
    ids[k] = r.data?.user?._id ?? r.data?.user?.id;
  }
  check('throwaway accounts created', tokens.admin && tokens.farmer);
  await User.updateOne({ _id: ids.admin }, { role: 'admin' });

  const me = await call(tokens.admin, '/auth/me');
  check('promoted account reports the admin role', me.data?.user?.role === 'admin');
  const farmerMe = await call(tokens.farmer, '/auth/me');
  check('new accounts are farmers', farmerMe.data?.user?.role === 'farmer');

  // Guard
  check('signed-out request is refused', (await call(null, '/admin/outlooks')).status === 401);
  check('farmer cannot open the admin console', (await call(tokens.farmer, '/admin/outlooks')).status === 403);

  // Validation
  const valid = {
    region: 'Maharashtra', title: 'Check — monsoon outlook', months: [6, 7, 8, 9],
    expectedPct: 85, chanceLess: 65, chanceMore: 10,
    source: 'IMD Long Range Forecast', sourceUrl: 'https://mausam.imd.gov.in/',
    issuedOn: new Date().toISOString().slice(0, 10),
    validUntil: new Date(Date.now() + 200 * 864e5).toISOString().slice(0, 10),
  };
  const bads = [
    ['unknown region', { region: 'Maharastra' }],
    ['no months', { months: [] }],
    ['month 13', { months: [6, 13] }],
    ['repeated month', { months: [6, 6] }],
    ['expected 40%', { expectedPct: 40 }],
    ['chances over 100', { chanceLess: 70, chanceMore: 40 }],
    ['plain http link', { sourceUrl: 'http://example.com' }],
    ['ends before issued', { validUntil: '2000-01-01' }],
  ];
  const results = await Promise.all(bads.map(([, patch]) => call(tokens.admin, '/admin/outlooks', { method: 'POST', body: { ...valid, ...patch } })));
  const missed = bads.filter((_, i) => results[i].status !== 400).map(([n]) => n);
  check('invalid outlooks are rejected', !missed.length, missed.length ? `accepted: ${missed.join(', ')}` : `${bads.length} cases`);

  // CRUD
  const created = await call(tokens.admin, '/admin/outlooks', { method: 'POST', body: valid });
  const oid = created.data?.outlook?._id;
  check('admin can publish an outlook', created.status === 201 && !!oid);
  const list = await call(tokens.admin, '/admin/outlooks');
  check('published outlook is listed as in force', list.data?.outlooks?.some((o) => o._id === oid && o.inForce));

  // Effect on a Maharashtra farm's kharif plan
  await call(tokens.farmer, '/profile', {
    method: 'PUT',
    body: { state: 'Maharashtra', district: 'Pune', taluka: 'Baramati', latitude: 18.15, longitude: 74.58, irrigation: 'rainfed', soilType: 'black', farmSize: 2 },
  });
  // District contingency plans for that farm's district
  const districts = await call(tokens.admin, '/admin/districts?state=Maharashtra');
  check('district list comes from registered farms', districts.data?.districts?.includes('Pune'), districts.data?.districts?.join(', '));
  const cp = { state: 'Maharashtra', district: 'pune', season: 'kharif', trigger: 'dry', advice: { en: 'If the monsoon is late by two weeks, sow pigeon pea and pearl millet instead of soybean.', mr: 'मान्सून दोन आठवडे उशिरा आल्यास सोयाबीनऐवजी तूर व बाजरी पेरा.' } };
  const cpBad = await Promise.all([
    call(tokens.admin, '/admin/contingency', { method: 'POST', body: { ...cp, state: 'Bombay' } }),
    call(tokens.admin, '/admin/contingency', { method: 'POST', body: { ...cp, trigger: 'storm' } }),
    call(tokens.admin, '/admin/contingency', { method: 'POST', body: { ...cp, advice: { en: '' } } }),
    call(tokens.farmer, '/admin/contingency', { method: 'POST', body: cp }),
  ]);
  check('invalid or unauthorised contingency plans are refused', cpBad.slice(0, 3).every((r) => r.status === 400) && cpBad[3].status === 403);
  const dryPlan = await call(tokens.admin, '/admin/contingency', { method: 'POST', body: cp });
  const wetPlan = await call(tokens.admin, '/admin/contingency', { method: 'POST', body: { ...cp, trigger: 'wet', advice: { en: 'In waterlogged fields open drains every 10 m and top-dress urea after the water drains.' } } });
  const rabiPlan = await call(tokens.admin, '/admin/contingency', { method: 'POST', body: { ...cp, season: 'rabi', advice: { en: 'Rabi-only advice that must not show in kharif.' } } });
  check('admin can add contingency plans', dryPlan.status === 201 && wetPlan.status === 201 && rabiPlan.status === 201);

  const plan = await call(tokens.farmer, '/predict', { method: 'POST', body: { soil: {}, season: 'kharif' } });
  const card = plan.data?.outlook;
  check('farm plan uses the official outlook', card?.sourceType === 'official' && card?.status === 'applied', card ? `${card.status} · ${card.source} · ${card.pct}%` : plan.data?.error);

  const cps = plan.data?.contingency ?? [];
  check('district plans reach the farm (district matched case-insensitively)', cps.length === 2, cps.map((p) => `${p.trigger}:${p.applies}`).join(', '));
  check('the plan the dry outlook calls for comes first and applies', cps[0]?.trigger === 'dry' && cps[0]?.applies === true && cps[1]?.applies === false);
  check('advice carries its translations', cps[0]?.advice?.mr?.startsWith('मान्सून'));
  const reopened = await call(tokens.farmer, `/predict/${plan.data?.id}`);
  check('saved plan keeps the advice it was given', reopened.data?.contingency?.length === 2);
  await call(tokens.admin, `/admin/contingency/${wetPlan.data?.plan?._id}`, { method: 'PUT', body: { ...cp, trigger: 'wet', advice: { en: 'Withdrawn wet advice for this check.' }, active: false } });
  const plan2 = await call(tokens.farmer, '/predict', { method: 'POST', body: { soil: {}, season: 'kharif' } });
  check('withdrawn contingency plan is no longer shown', plan2.data?.contingency?.length === 1);
  check('admin can delete a contingency plan', (await call(tokens.admin, `/admin/contingency/${rabiPlan.data?.plan?._id}`, { method: 'DELETE' })).ok);

  // Harvest report on that plan reaches the pooled summary, without the village.
  const top = plan.data?.recommendations?.[0];
  await call(tokens.farmer, `/predict/${plan.data?.id}/feedback`, { method: 'PUT', body: { crop: top?.crop, rain: 'less', outcome: 'poor', yieldPerAcre: 3, note: 'Check note' } });
  check('farmer cannot read the harvest summary', (await call(tokens.farmer, '/admin/feedback')).status === 403);
  const summary = await call(tokens.admin, '/admin/feedback');
  const row = summary.data?.crops?.find((c) => c.crop === top?.crop);
  check('harvest report counted for its crop', row?.reports >= 1 && row?.poor >= 1, row ? `${row.label}: ${row.avgYield} vs ${row.avgExpected} q/acre` : summary.data?.error);
  check('report scored against the outlook the plan showed', summary.data?.rain?.less?.less >= 1);
  const mine = summary.data?.recent?.find((n) => n.note === 'Check note');
  check('notes show district and state only', mine && !/Baramati/.test(mine.place), mine?.place);

  // Rain alert for the outlook, to the opted-in Maharashtra farmer only, once.
  await call(tokens.farmer, '/auth/alerts', { method: 'PUT', body: { channel: 'sms', phone: '9876500000', lang: 'hi', consent: true } });
  const sent = await call(tokens.admin, `/admin/outlooks/${oid}/alert`, { method: 'POST' });
  check('outlook alert goes to the opted-in farmer', sent.ok && sent.data.sent + sent.data.logged >= 1 && !sent.data.failed, sent.data ? `provider ${sent.data.provider}: ${sent.data.sent} sent, ${sent.data.logged} logged` : '');
  const log = await AlertLog.findOne({ user: ids.farmer, key: `outlook:${oid}` }).lean();
  check('alert is in the farmer\'s language and says less rain', /सामान्य से कम बारिश/.test(log?.message ?? ''), log?.message?.slice(0, 80));
  const again = await call(tokens.admin, `/admin/outlooks/${oid}/alert`, { method: 'POST' });
  check('pressing send again does not repeat the alert', again.ok && again.data.skipped >= 1 && !again.data.sent && !again.data.logged);
  check('farmer cannot send alerts', (await call(tokens.farmer, `/admin/outlooks/${oid}/alert`, { method: 'POST' })).status === 403);

  const edited = await call(tokens.admin, `/admin/outlooks/${oid}`, { method: 'PUT', body: { ...valid, active: false } });
  check('admin can withdraw an outlook', edited.ok && edited.data?.outlook?.active === false);
  const after = await call(tokens.farmer, '/predict', { method: 'POST', body: { soil: {}, season: 'kharif' } });
  check('withdrawn outlook no longer applies', after.data?.outlook?.sourceType !== 'official', after.data?.outlook?.status);

  const removed = await call(tokens.admin, `/admin/outlooks/${oid}`, { method: 'DELETE' });
  check('admin can delete an outlook', removed.ok);
  check('deleting it twice says not found', (await call(tokens.admin, `/admin/outlooks/${oid}`, { method: 'DELETE' })).status === 404);

  // Roles
  const found = await call(tokens.admin, `/admin/users?q=${encodeURIComponent(accounts.farmer.email)}`);
  check('admin can find an account', found.data?.users?.length === 1);
  const empty = await call(tokens.admin, '/admin/users?q=');
  check('empty search lists nobody', empty.ok && empty.data.users.length === 0);
  const promote = await call(tokens.admin, `/admin/users/${ids.farmer}/role`, { method: 'PATCH', body: { role: 'advisor' } });
  check('admin can make a farmer an advisor', promote.data?.user?.role === 'advisor');
  check('advisor still cannot open the admin console', (await call(tokens.farmer, '/admin/outlooks')).status === 403);
  check('unknown role is rejected', (await call(tokens.admin, `/admin/users/${ids.farmer}/role`, { method: 'PATCH', body: { role: 'owner' } })).status === 400);
  check('admin cannot demote themselves', (await call(tokens.admin, `/admin/users/${ids.admin}/role`, { method: 'PATCH', body: { role: 'farmer' } })).status === 400);

  // Account deletion removes everything stored for the farmer.
  const gone = await call(tokens.farmer, '/auth/me', { method: 'DELETE', body: { password } });
  const left = await Promise.all([User.countDocuments({ _id: ids.farmer }), Profile.countDocuments({ user: ids.farmer }), Prediction.countDocuments({ user: ids.farmer }), AlertLog.countDocuments({ user: ids.farmer })]);
  check('deleting an account removes the user, farm, plans and alert log', gone.ok && left.every((n) => n === 0), `left: ${left.join('/')}`);
  check('a deleted account cannot sign in', (await call(null, '/auth/login', { method: 'POST', body: { email: accounts.farmer.email, password } })).status === 401);
} finally {
  const userIds = Object.values(ids).filter(Boolean);
  await Promise.all([
    Prediction.deleteMany({ user: { $in: userIds } }),
    Profile.deleteMany({ user: { $in: userIds } }),
    SeasonOutlook.deleteMany({ createdBy: { $in: userIds } }),
    ContingencyPlan.deleteMany({ createdBy: { $in: userIds } }),
    AlertLog.deleteMany({ user: { $in: userIds } }),
    User.deleteMany({ _id: { $in: userIds } }),
  ]);
  await mongoose.disconnect();
}

console.log(`\n  ${passed} passed, ${failed} failed (throwaway accounts removed)\n`);
process.exit(failed ? 1 : 0);
