import jwt from 'jsonwebtoken';
import User from '../models/User.js';

/**
 * Placeholder values that must never be used to sign real sessions. A token signed with a
 * secret anybody can read from .env.example can be forged for any account, so these are
 * rejected outright rather than silently accepted.
 */
const PLACEHOLDERS = new Set([
  'change-this-to-a-long-random-string',
  'dev-secret-change-me',
  'secret',
  'changeme',
]);

/**
 * Validated once at boot (see assertJwtSecret) so a misconfiguration fails immediately
 * and loudly, instead of the server coming up and issuing forgeable tokens.
 */
const SECRET = () => process.env.JWT_SECRET;

/** Called during startup — throws unless a usable secret is configured. */
export function assertJwtSecret() {
  const secret = process.env.JWT_SECRET;

  if (!secret) {
    throw new Error(
      'JWT_SECRET is not set. Copy server/.env.example to server/.env and set it to a long ' +
      'random string, e.g.\n    node -e "console.log(require(\'crypto\').randomBytes(48).toString(\'base64url\'))"'
    );
  }
  if (PLACEHOLDERS.has(secret)) {
    throw new Error(
      `JWT_SECRET is still the placeholder value "${secret}". Anyone reading .env.example could ` +
      'forge a session for any account. Generate a real one:\n' +
      '    node -e "console.log(require(\'crypto\').randomBytes(48).toString(\'base64url\'))"'
    );
  }
  if (secret.length < 32) {
    throw new Error(
      `JWT_SECRET is only ${secret.length} characters. Use at least 32 — ideally 48 random bytes.`
    );
  }
}

export function signToken(userId) {
  return jwt.sign({ sub: String(userId) }, SECRET(), {
    expiresIn: process.env.JWT_EXPIRES || '7d',
  });
}

/** Guards every route that touches user data. */
export async function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;

  if (!token) {
    return res.status(401).json({ error: 'Sign in to continue' });
  }

  try {
    const payload = jwt.verify(token, SECRET());
    const user = await User.findById(payload.sub);
    if (!user) return res.status(401).json({ error: 'Account no longer exists' });

    req.user = user;
    next();
  } catch {
    return res.status(401).json({ error: 'Your session has expired — please sign in again' });
  }
}

/** After requireAuth: allow only the given roles (admin always passes). */
export function requireRole(...roles) {
  return (req, res, next) => {
    const role = req.user?.effectiveRole?.() ?? 'farmer';
    if (role === 'admin' || roles.includes(role)) return next();
    return res.status(403).json({ error: 'You do not have access to this page' });
  };
}
