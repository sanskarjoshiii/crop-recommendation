import express from 'express';
import mongoose from 'mongoose';
import SeasonOutlook from '../models/SeasonOutlook.js';
import User from '../models/User.js';
import Prediction from '../models/Prediction.js';
import Profile from '../models/Profile.js';
import ContingencyPlan, { TRIGGERS, PLAN_SEASONS } from '../models/ContingencyPlan.js';
import { STATES } from '../data/regions.js';
import { alertText, sendAlert, providerName } from '../services/notify.js';
import { classify } from '../services/seasonalForecast.js';
import { metaFor } from '../data/cropMeta.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { REGIONS } from '../data/regions.js';

/**
 * Admin console: official seasonal outlooks (IMD) and who may act as an advisor.
 * Everything here is admin-only; the role check runs after the session check.
 */
const router = express.Router();
router.use(requireAuth, requireRole('admin'));

const bad = (res, error) => res.status(400).json({ error });
const isId = (id) => mongoose.isValidObjectId(id);

/** Parse a yyyy-mm-dd (or ISO) string; null if absent, NaN-date if malformed. */
function parseDate(v) {
  if (v === undefined || v === null || v === '') return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? undefined : d;
}

/**
 * Validate an outlook body. Returns { value } or { error }. Rules beyond the schema's:
 * months unique and in sowing order as entered, valid-until not before issued-on.
 */
function readOutlook(b = {}) {
  const region = String(b.region ?? '').trim();
  if (!REGIONS.includes(region)) return { error: 'Choose India or a state from the list' };

  const title = String(b.title ?? '').trim();
  if (title.length < 3 || title.length > 120) return { error: 'Give the outlook a title (3–120 characters)' };

  const months = Array.isArray(b.months) ? b.months.map(Number) : [];
  if (!months.length || months.some((m) => !Number.isInteger(m) || m < 1 || m > 12)) return { error: 'Pick the months the outlook covers' };
  if (new Set(months).size !== months.length) return { error: 'Each month can be picked once' };

  const expectedPct = Number(b.expectedPct);
  if (!Number.isFinite(expectedPct) || expectedPct < 50 || expectedPct > 150) return { error: 'Expected rainfall must be 50–150% of normal' };

  const chanceLess = Number(b.chanceLess);
  const chanceMore = Number(b.chanceMore);
  for (const [n, v] of [['less', chanceLess], ['more', chanceMore]]) {
    if (!Number.isFinite(v) || v < 0 || v > 100) return { error: `Chance of ${n} rain must be 0–100%` };
  }
  if (chanceLess + chanceMore > 100) return { error: 'Chances of less and more rain cannot add up to more than 100%' };

  const source = String(b.source ?? '').trim() || 'IMD Long Range Forecast';
  if (source.length > 120) return { error: 'Source is too long' };
  const sourceUrl = String(b.sourceUrl ?? '').trim();
  if (sourceUrl && !/^https:\/\/\S+$/i.test(sourceUrl)) return { error: 'Source link must start with https://' };

  const issuedOn = parseDate(b.issuedOn);
  const validUntil = parseDate(b.validUntil);
  const nextUpdate = parseDate(b.nextUpdate);
  if (!issuedOn) return { error: 'Enter the date the outlook was issued' };
  if (!validUntil) return { error: 'Enter the last day the outlook applies' };
  if (nextUpdate === undefined) return { error: 'Next update is not a valid date' };
  if (validUntil < issuedOn) return { error: 'Valid until cannot be before the issue date' };

  return {
    value: {
      region, title, months,
      expectedPct: Math.round(expectedPct), chanceLess: Math.round(chanceLess), chanceMore: Math.round(chanceMore),
      source, sourceUrl, issuedOn, validUntil, nextUpdate: nextUpdate ?? null,
      active: b.active === undefined ? true : Boolean(b.active),
    },
  };
}

router.get('/meta', (req, res) => res.json({ regions: REGIONS, states: STATES, roles: ['farmer', 'advisor', 'admin'], triggers: TRIGGERS, seasons: PLAN_SEASONS }));

router.get('/outlooks', async (req, res, next) => {
  try {
    const list = await SeasonOutlook.find().sort({ issuedOn: -1 }).limit(200).lean();
    const now = new Date();
    res.json({ outlooks: list.map((o) => ({ ...o, inForce: o.active && new Date(o.validUntil) >= now })) });
  } catch (err) { next(err); }
});

router.post('/outlooks', async (req, res, next) => {
  try {
    const { value, error } = readOutlook(req.body);
    if (error) return bad(res, error);
    const doc = await SeasonOutlook.create({ ...value, createdBy: req.user._id });
    res.status(201).json({ outlook: doc });
  } catch (err) { next(err); }
});

router.put('/outlooks/:id', async (req, res, next) => {
  try {
    if (!isId(req.params.id)) return res.status(404).json({ error: 'Outlook not found' });
    const { value, error } = readOutlook(req.body);
    if (error) return bad(res, error);
    const doc = await SeasonOutlook.findByIdAndUpdate(req.params.id, value, { new: true, runValidators: true });
    if (!doc) return res.status(404).json({ error: 'Outlook not found' });
    res.json({ outlook: doc });
  } catch (err) { next(err); }
});

router.delete('/outlooks/:id', async (req, res, next) => {
  try {
    if (!isId(req.params.id)) return res.status(404).json({ error: 'Outlook not found' });
    const doc = await SeasonOutlook.findByIdAndDelete(req.params.id);
    if (!doc) return res.status(404).json({ error: 'Outlook not found' });
    res.json({ ok: true });
  } catch (err) { next(err); }
});

/**
 * Alert farmers who opted in about an official outlook: every farm in its state, or every
 * farm for an all-India outlook. Each farmer gets it once, however often this is pressed.
 */
router.post('/outlooks/:id/alert', async (req, res, next) => {
  try {
    if (!isId(req.params.id)) return res.status(404).json({ error: 'Outlook not found' });
    const o = await SeasonOutlook.findById(req.params.id).lean();
    if (!o) return res.status(404).json({ error: 'Outlook not found' });
    if (!o.active || new Date(o.validUntil) < new Date()) return bad(res, 'Only an outlook in force can be sent');

    const users = await User.find({ 'alerts.channel': { $in: ['sms', 'whatsapp'] } });
    const profiles = await Profile.find({ user: { $in: users.map((u) => u._id) } }).select('user state').lean();
    const stateOf = Object.fromEntries(profiles.map((p) => [String(p.user), p.state]));
    // Same rule the crop plan uses, so the alert never says something the plan does not.
    const { lean } = classify(o.expectedPct, o.chanceLess / 100, o.chanceMore / 100);

    const counts = { sent: 0, logged: 0, skipped: 0, failed: 0 };
    for (const u of users) {
      const state = stateOf[String(u._id)];
      if (!state || (o.region !== 'India' && o.region !== state)) continue;
      const body = alertText({ lang: u.alerts.lang, lean, pct: o.expectedPct, months: o.months, place: o.region === 'India' ? state : o.region, source: o.source });
      counts[await sendAlert(u, `outlook:${o._id}`, body)]++;
    }
    res.json({ provider: providerName(), ...counts });
  } catch (err) { next(err); }
});

/** Find accounts by email or name. Requires a query so the console never dumps every user. */
router.get('/users', async (req, res, next) => {
  try {
    const q = String(req.query.q ?? '').trim();
    if (q.length < 2) return res.json({ users: [] });
    const rx = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    const users = await User.find({ $or: [{ email: rx }, { name: rx }] }).sort({ createdAt: -1 }).limit(20);
    res.json({ users: users.map((u) => ({ id: u._id, name: u.name, email: u.email, role: u.effectiveRole(), fromEnv: u.effectiveRole() === 'admin' && u.role !== 'admin', createdAt: u.createdAt })) });
  } catch (err) { next(err); }
});

router.patch('/users/:id/role', async (req, res, next) => {
  try {
    if (!isId(req.params.id)) return res.status(404).json({ error: 'Account not found' });
    const role = String(req.body?.role ?? '');
    if (!['farmer', 'advisor', 'admin'].includes(role)) return bad(res, 'Role must be farmer, advisor or admin');
    if (String(req.params.id) === String(req.user._id)) return bad(res, 'You cannot change your own role');
    const user = await User.findByIdAndUpdate(req.params.id, { role }, { new: true });
    if (!user) return res.status(404).json({ error: 'Account not found' });
    res.json({ user: { id: user._id, name: user.name, email: user.email, role: user.effectiveRole() } });
  } catch (err) { next(err); }
});

function readPlan(b = {}) {
  const state = String(b.state ?? '').trim();
  if (!STATES.includes(state)) return { error: 'Choose a state from the list' };
  const district = String(b.district ?? '').trim();
  if (district.length < 2 || district.length > 80) return { error: 'Enter the district' };
  const season = String(b.season ?? 'all');
  if (!PLAN_SEASONS.includes(season)) return { error: 'Choose a season' };
  const trigger = String(b.trigger ?? '');
  if (!TRIGGERS.includes(trigger)) return { error: 'Choose when this advice applies' };
  const advice = {};
  for (const l of ['en', 'hi', 'mr']) {
    advice[l] = String(b.advice?.[l] ?? '').trim();
    if (advice[l].length > 1200) return { error: 'Keep each advice text under 1200 characters' };
  }
  if (advice.en.length < 10) return { error: 'Write the advice in English (at least a sentence)' };
  const source = String(b.source ?? '').trim() || 'District Agriculture Contingency Plan (ICAR-CRIDA)';
  if (source.length > 120) return { error: 'Source is too long' };
  const sourceUrl = String(b.sourceUrl ?? '').trim();
  if (sourceUrl && !/^https:\/\/\S+$/i.test(sourceUrl)) return { error: 'Source link must start with https://' };
  return { value: { state, district, season, trigger, advice, source, sourceUrl, active: b.active === undefined ? true : Boolean(b.active) } };
}

/** Districts farmers have actually registered in a state, so plans match their spelling. */
router.get('/districts', async (req, res, next) => {
  try {
    const state = String(req.query.state ?? '');
    if (!STATES.includes(state)) return res.json({ districts: [] });
    const list = await Profile.distinct('district', { state });
    res.json({ districts: list.filter(Boolean).sort() });
  } catch (err) { next(err); }
});

router.get('/contingency', async (req, res, next) => {
  try {
    res.json({ plans: await ContingencyPlan.find().sort({ state: 1, district: 1, updatedAt: -1 }).limit(500).lean() });
  } catch (err) { next(err); }
});

router.post('/contingency', async (req, res, next) => {
  try {
    const { value, error } = readPlan(req.body);
    if (error) return bad(res, error);
    res.status(201).json({ plan: await ContingencyPlan.create({ ...value, createdBy: req.user._id }) });
  } catch (err) { next(err); }
});

router.put('/contingency/:id', async (req, res, next) => {
  try {
    if (!isId(req.params.id)) return res.status(404).json({ error: 'Plan not found' });
    const { value, error } = readPlan(req.body);
    if (error) return bad(res, error);
    const plan = await ContingencyPlan.findByIdAndUpdate(req.params.id, value, { new: true, runValidators: true });
    if (!plan) return res.status(404).json({ error: 'Plan not found' });
    res.json({ plan });
  } catch (err) { next(err); }
});

router.delete('/contingency/:id', async (req, res, next) => {
  try {
    if (!isId(req.params.id)) return res.status(404).json({ error: 'Plan not found' });
    const plan = await ContingencyPlan.findByIdAndDelete(req.params.id);
    if (!plan) return res.status(404).json({ error: 'Plan not found' });
    res.json({ ok: true });
  } catch (err) { next(err); }
});

/**
 * Harvest reports, pooled: how each crop did against the yield we expected, and whether
 * the rain outlook shown with the plan matched the rain farmers saw. No names or contact
 * details leave this endpoint, only the district.
 */
router.get('/feedback', async (req, res, next) => {
  try {
    const rows = await Prediction.find({ feedback: { $exists: true } })
      .sort({ 'feedback.at': -1 }).limit(2000)
      .select('feedback outlook recommendations.crop recommendations.profit.yieldPerAcre others.crop others.profit.yieldPerAcre location.label season').lean();

    const crops = {};
    const rain = { less: { less: 0, normal: 0, more: 0 }, more: { less: 0, normal: 0, more: 0 }, normal: { less: 0, normal: 0, more: 0 } };
    let sown = 0;
    for (const r of rows) {
      const fb = r.feedback;
      // What the plan told the farmer to expect: a lean only if the forecast was applied.
      const told = r.outlook?.status === 'applied' ? (r.outlook.lean === 'dry' ? 'less' : r.outlook.lean === 'wet' ? 'more' : 'normal') : 'normal';
      rain[told][fb.rain]++;
      if (!fb.crop) continue;
      sown++;
      const c = (crops[fb.crop] ??= { crop: fb.crop, label: metaFor(fb.crop).label, reports: 0, good: 0, ok: 0, poor: 0, yields: [], expected: [] });
      c.reports++;
      c[fb.outcome]++;
      const planned = [...(r.recommendations ?? []), ...(r.others ?? [])].find((x) => x.crop === fb.crop);
      if (fb.yieldPerAcre != null && planned?.profit?.yieldPerAcre != null) {
        c.yields.push(fb.yieldPerAcre);
        c.expected.push(planned.profit.yieldPerAcre);
      }
    }
    const avg = (a) => (a.length ? Math.round((a.reduce((s, x) => s + x, 0) / a.length) * 10) / 10 : null);
    res.json({
      total: rows.length,
      sown,
      crops: Object.values(crops)
        .map(({ yields, expected, ...c }) => ({ ...c, yieldReports: yields.length, avgYield: avg(yields), avgExpected: avg(expected) }))
        .sort((a, b) => b.reports - a.reports),
      rain,
      recent: rows.filter((r) => r.feedback.note).slice(0, 10).map((r) => ({
        at: r.feedback.at, place: (r.location?.label ?? '').split(', ').slice(-2).join(', '), crop: r.feedback.crop ? metaFor(r.feedback.crop).label : null,
        outcome: r.feedback.outcome, note: r.feedback.note,
      })),
    });
  } catch (err) { next(err); }
});

export default router;
