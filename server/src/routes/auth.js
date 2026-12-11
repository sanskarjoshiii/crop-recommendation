import express from 'express';
import User from '../models/User.js';
import Profile from '../models/Profile.js';
import Prediction from '../models/Prediction.js';
import AlertLog from '../models/AlertLog.js';
import { indianMobile, NOTICE_VERSION } from '../services/notify.js';
import { signToken, requireAuth } from '../middleware/auth.js';

const router = express.Router();

router.post('/register', async (req, res, next) => {
  try {
    const { name, email, password, phone } = req.body ?? {};

    if (!name?.trim()) return res.status(400).json({ error: 'Name is required' });
    if (!email?.trim()) return res.status(400).json({ error: 'Email is required' });
    if (!password || password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters' });
    }

    const existing = await User.findOne({ email: email.toLowerCase().trim() });
    if (existing) return res.status(409).json({ error: 'An account with this email already exists' });

    const user = await User.create({
      name: name.trim(),
      email: email.toLowerCase().trim(),
      phone: phone?.trim() ?? '',
      passwordHash: await User.hashPassword(password),
    });

    res.status(201).json({ token: signToken(user._id), user: user.toJSON(), hasProfile: false });
  } catch (err) {
    next(err);
  }
});

router.post('/login', async (req, res, next) => {
  try {
    const { email, password } = req.body ?? {};
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }

    // passwordHash is select:false, so request it explicitly.
    const user = await User.findOne({ email: email.toLowerCase().trim() }).select('+passwordHash');
    if (!user || !(await user.verifyPassword(password))) {
      // Same message either way — don't reveal which accounts exist.
      return res.status(401).json({ error: 'Incorrect email or password' });
    }

    const profile = await Profile.findOne({ user: user._id });
    res.json({ token: signToken(user._id), user: user.toJSON(), hasProfile: !!profile });
  } catch (err) {
    next(err);
  }
});

router.get('/me', requireAuth, async (req, res, next) => {
  try {
    const profile = await Profile.findOne({ user: req.user._id });
    res.json({ user: req.user.toJSON(), profile, hasProfile: !!profile });
  } catch (err) {
    next(err);
  }
});

const alertState = (u) => ({
  channel: u.alerts?.channel ?? null,
  phone: u.alerts?.phone ?? '',
  lang: u.alerts?.lang ?? 'en',
  consentAt: u.alerts?.consentAt ?? null,
  withdrawnAt: u.alerts?.withdrawnAt ?? null,
  noticeVersion: NOTICE_VERSION,
});

router.get('/alerts', requireAuth, (req, res) => res.json({ alerts: alertState(req.user) }));

/** Turn rain alerts on. Consent must be an explicit yes to the current notice. */
router.put('/alerts', requireAuth, async (req, res, next) => {
  try {
    const { channel, phone, lang, consent } = req.body ?? {};
    if (!['sms', 'whatsapp'].includes(channel)) return res.status(400).json({ error: 'Choose SMS or WhatsApp' });
    const number = indianMobile(phone);
    if (!number) return res.status(400).json({ error: 'Enter a 10-digit Indian mobile number' });
    if (consent !== true) return res.status(400).json({ error: 'Please agree to receive alerts first' });
    req.user.alerts = {
      channel, phone: number, lang: ['en', 'hi', 'mr'].includes(lang) ? lang : 'en',
      consentAt: new Date(), noticeVersion: NOTICE_VERSION, withdrawnAt: null,
    };
    await req.user.save();
    res.json({ alerts: alertState(req.user) });
  } catch (err) {
    next(err);
  }
});

/** Withdraw consent: alerts stop and the number kept for them is erased. */
router.delete('/alerts', requireAuth, async (req, res, next) => {
  try {
    req.user.alerts = { channel: null, phone: '', lang: req.user.alerts?.lang ?? 'en', consentAt: null, noticeVersion: '', withdrawnAt: new Date() };
    await req.user.save();
    res.json({ alerts: alertState(req.user) });
  } catch (err) {
    next(err);
  }
});

/** Delete the account and everything stored for it. Asks for the password again. */
router.delete('/me', requireAuth, async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id).select('+passwordHash');
    if (!user || !(await user.verifyPassword(String(req.body?.password ?? '')))) {
      // 403, not 401: the session is fine, and the client signs out on 401.
      return res.status(403).json({ error: 'Password is not correct' });
    }
    await Promise.all([
      Prediction.deleteMany({ user: user._id }),
      Profile.deleteMany({ user: user._id }),
      AlertLog.deleteMany({ user: user._id }),
    ]);
    await User.deleteOne({ _id: user._id });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

export default router;
