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
  const plan = await call(tokens.farmer, '/predict', { method: 'POST', body: { soil: {}, season: 'kharif' } });
  const card = plan.data?.outlook;
  check('farm plan uses the official outlook', card?.sourceType === 'official' && card?.status === 'applied', card ? `${card.status} · ${card.source} · ${card.pct}%` : plan.data?.error);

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
} finally {
  const userIds = Object.values(ids).filter(Boolean);
  await Promise.all([
    Prediction.deleteMany({ user: { $in: userIds } }),
    Profile.deleteMany({ user: { $in: userIds } }),
    SeasonOutlook.deleteMany({ createdBy: { $in: userIds } }),
    User.deleteMany({ _id: { $in: userIds } }),
  ]);
  await mongoose.disconnect();
}

console.log(`\n  ${passed} passed, ${failed} failed (throwaway accounts removed)\n`);
process.exit(failed ? 1 : 0);
