import express from 'express';
import User from '../models/User.js';
import Profile from '../models/Profile.js';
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

export default router;
