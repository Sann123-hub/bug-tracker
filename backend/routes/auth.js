const router = require('express').Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const auth = require('../middleware/auth');
const { asyncHandler, HttpError } = require('../utils/asyncHandler');
const { text, email: readEmail, password: readPassword } = require('../utils/validate');
const { hit, reset, rateLimit } = require('../middleware/rateLimit');

const LOCK_AFTER = 6;
const LOCK_MINUTES = 15;
const LOGIN_WINDOW_MS = 10 * 60 * 1000;
const LOGIN_ATTEMPTS = 8;

const sign = (u) =>
  jwt.sign({ id: u._id, sv: u.sessionVersion || 0 }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '12h',
  });

// Compared against when the email is unknown, so a missing account and a wrong
// password take the same amount of time and cannot be told apart.
let dummyHash = null;
const compareAgainstNothing = async (password) => {
  if (!dummyHash) dummyHash = await bcrypt.hash('a-password-that-is-never-used', 10);
  await bcrypt.compare(password, dummyHash);
};

router.post(
  '/register',
  rateLimit({
    name: 'register',
    max: 10,
    windowMs: 60 * 60 * 1000,
    message: 'Too many accounts created from this network. Try again later.',
  }),
  asyncHandler(async (req, res) => {
    const name = text(req.body.name, { field: 'Name', max: 60, required: true });
    const email = readEmail(req.body.email);
    const password = readPassword(req.body.password);

    if (await User.exists({ email })) throw new HttpError(409, 'Email already registered');

    // Role is never read from the body: self-registration always creates a
    // developer. Manager accounts are provisioned by the seed or an existing
    // manager, never by the person registering.
    const user = await User.create({
      name,
      email,
      password: await bcrypt.hash(password, 10),
      role: 'developer',
      lastLoginAt: new Date(),
    });

    res.status(201).json({ token: sign(user), user: user.toPublic() });
  })
);

router.post(
  '/login',
  // One window per address (stops a client hammering any account) and one per
  // address+email (stops password guessing against a single account).
  rateLimit({
    name: 'login-ip',
    max: 30,
    windowMs: LOGIN_WINDOW_MS,
    message: 'Too many sign-in attempts from this network. Try again in a few minutes.',
  }),
  asyncHandler(async (req, res) => {
    const email = readEmail(req.body.email);
    const password = String(req.body.password || '');
    if (!password) throw new HttpError(400, 'Password is required');

    const key = `login-account:${req.ip}:${email}`;
    if (!hit(key, LOGIN_ATTEMPTS, LOGIN_WINDOW_MS).allowed) {
      throw new HttpError(429, 'Too many attempts for this account. Try again in a few minutes.');
    }

    const user = await User.findOne({ email }).select('+password +failedLogins +lockedUntil');
    if (!user) {
      await compareAgainstNothing(password);
      throw new HttpError(401, 'Invalid email or password');
    }

    const lockedFor = user.lockMinutes();
    if (lockedFor > 0) {
      throw new HttpError(429, `This account is locked for ${lockedFor} more minute(s) after repeated failures.`);
    }

    if (!(await bcrypt.compare(password, user.password))) {
      user.failedLogins = (user.failedLogins || 0) + 1;
      if (user.failedLogins >= LOCK_AFTER) {
        user.lockedUntil = new Date(Date.now() + LOCK_MINUTES * 60 * 1000);
        user.failedLogins = 0;
      }
      await user.save();
      // Same message either way so accounts cannot be enumerated.
      throw new HttpError(401, 'Invalid email or password');
    }

    user.failedLogins = 0;
    user.lockedUntil = null;
    user.lastLoginAt = new Date();
    await user.save();
    reset(key);

    res.json({ token: sign(user), user: user.toPublic() });
  })
);

// The client calls this before rendering so a stored token is proven still valid.
router.get(
  '/me',
  auth,
  asyncHandler(async (req, res) => {
    res.set('Cache-Control', 'no-store');
    res.json(req.user.toPublic());
  })
);

// Revokes every token issued for this account, including this one.
router.post(
  '/logout',
  auth,
  asyncHandler(async (req, res) => {
    await User.updateOne({ _id: req.userId }, { $inc: { sessionVersion: 1 } });
    res.set('Cache-Control', 'no-store');
    res.json({ message: 'Signed out' });
  })
);

// Rotates the password, revokes older sessions and returns a fresh token so the
// current tab stays signed in.
router.post(
  '/password',
  auth,
  asyncHandler(async (req, res) => {
    const current = String(req.body.currentPassword || '');
    const next = readPassword(req.body.newPassword, 'New password');
    if (current === next) throw new HttpError(400, 'Choose a password you have not used here before');

    const user = await User.findById(req.userId).select('+password');
    if (!user || !(await bcrypt.compare(current, user.password))) {
      throw new HttpError(401, 'Your current password is incorrect');
    }

    user.password = await bcrypt.hash(next, 10);
    user.sessionVersion = (user.sessionVersion || 0) + 1;
    await user.save();

    res.set('Cache-Control', 'no-store');
    res.json({ token: sign(user), user: user.toPublic() });
  })
);

module.exports = router;
