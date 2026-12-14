const express = require('express');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { AVATAR_COLORS } = require('../models/User');
const { protect } = require('../middleware/auth');
const { permissionsOf, isSuperAdmin } = require('../lib/permissions');

const router = express.Router();

const signToken = (id) =>
  jwt.sign({ id }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  });

const userResponse = (user) => ({
  id: user._id,
  name: user.name,
  email: user.email,
  role: user.role,
  // staff only: which role they hold and what it allows (customers get null / [])
  staffRole: user.role === 'admin' && user.staffRole && user.staffRole.name
    ? { id: user.staffRole._id, name: user.staffRole.name }
    : null,
  isSuperAdmin: isSuperAdmin(user),
  permissions: permissionsOf(user),
  phone: user.phone || '',
  dateOfBirth: user.dateOfBirth ? new Date(user.dateOfBirth).toISOString().slice(0, 10) : '',
  gender: user.gender || '',
  bio: user.bio || '',
  avatar: user.avatar || '',
  avatarColor: user.avatarColor || 'indigo',
  address: {
    street: (user.address && user.address.street) || '',
    city: (user.address && user.address.city) || '',
    postalCode: (user.address && user.address.postalCode) || '',
    country: (user.address && user.address.country) || '',
  },
  preferences: {
    orderUpdates: user.preferences ? user.preferences.orderUpdates !== false : true,
    promotions: !!(user.preferences && user.preferences.promotions),
    newsletter: !!(user.preferences && user.preferences.newsletter),
  },
  createdAt: user.createdAt,
});

const EMAIL_RE = /^\S+@\S+\.\S+$/;
const PHONE_RE = /^[0-9+\-\s()]{7,20}$/;
const AVATAR_RE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;

// POST /api/auth/register
router.post('/register', async (req, res, next) => {
  try {
    const { name, email, password } = req.body;

    if (typeof name !== 'string' || typeof email !== 'string' || typeof password !== 'string' ||
        !name.trim() || !email.trim() || !password) {
      return res.status(400).json({ message: 'Name, email and password are required' });
    }
    if (!EMAIL_RE.test(email.trim())) {
      return res.status(400).json({ message: 'Please enter a valid email address' });
    }
    if (password.length < 6) {
      return res.status(400).json({ message: 'Password must be at least 6 characters' });
    }

    const exists = await User.findOne({ email: email.trim().toLowerCase() });
    if (exists) {
      return res.status(409).json({ message: 'Email already registered' });
    }

    const user = await User.create({ name: name.trim(), email: email.trim(), password });
    res.status(201).json({ token: signToken(user._id), user: userResponse(user) });
  } catch (err) {
    if (err.code === 11000) return res.status(409).json({ message: 'Email already registered' });
    next(err);
  }
});

// POST /api/auth/login
router.post('/login', async (req, res, next) => {
  try {
    const { email, password } = req.body;

    if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password) {
      return res.status(400).json({ message: 'Email and password are required' });
    }

    const user = await User.findOne({ email: email.trim().toLowerCase() }).select('+password').populate('staffRole');
    if (!user || !(await user.comparePassword(password))) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }
    if (user.active === false) {
      return res.status(403).json({ message: 'This account has been suspended. Contact the store owner.' });
    }

    res.json({ token: signToken(user._id), user: userResponse(user) });
  } catch (err) {
    next(err);
  }
});

// GET /api/auth/me  (protected)
router.get('/me', protect, (req, res) => {
  res.json({ user: userResponse(req.user) });
});

// PUT /api/auth/profile  (protected)
// Partial update: only the fields that are sent get changed, so every tab on the
// profile page can save on its own.
router.put('/profile', protect, async (req, res, next) => {
  try {
    const body = req.body || {};
    const has = (key) => Object.prototype.hasOwnProperty.call(body, key);
    const fail = (message) => res.status(400).json({ message });

    const user = await User.findById(req.user._id).select('+password').populate('staffRole');
    if (!user) return res.status(401).json({ message: 'User no longer exists' });

    // ----- name -----
    if (has('name')) {
      if (typeof body.name !== 'string' || body.name.trim().length < 2 || body.name.trim().length > 60) {
        return fail('Name must be between 2 and 60 characters');
      }
      user.name = body.name.trim();
    }

    // ----- email (needs the current password) -----
    if (has('email')) {
      if (typeof body.email !== 'string' || !EMAIL_RE.test(body.email.trim())) {
        return fail('Please enter a valid email address');
      }
      const newEmail = body.email.trim().toLowerCase();
      if (newEmail !== user.email) {
        if (typeof body.currentPassword !== 'string' || !body.currentPassword) {
          return fail('Enter your current password to change your email');
        }
        if (!(await user.comparePassword(body.currentPassword))) {
          return res.status(401).json({ message: 'Current password is incorrect' });
        }
        const taken = await User.findOne({ email: newEmail, _id: { $ne: user._id } });
        if (taken) return res.status(409).json({ message: 'That email is already used by another account' });
        user.email = newEmail;
      }
    }

    // ----- simple personal fields -----
    if (has('phone')) {
      const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
      if (phone && !PHONE_RE.test(phone)) return fail('Please enter a valid phone number');
      user.phone = phone;
    }

    if (has('dateOfBirth')) {
      if (!body.dateOfBirth) {
        user.dateOfBirth = null;
      } else {
        const d = new Date(body.dateOfBirth);
        if (isNaN(d.getTime()) || d > new Date() || d.getFullYear() < 1900) {
          return fail('Please enter a valid date of birth');
        }
        user.dateOfBirth = d;
      }
    }

    if (has('gender')) {
      if (!['', 'male', 'female', 'other', 'prefer-not'].includes(body.gender)) return fail('Invalid gender option');
      user.gender = body.gender;
    }

    if (has('bio')) {
      const bio = typeof body.bio === 'string' ? body.bio.trim() : '';
      if (bio.length > 200) return fail('Bio can be at most 200 characters');
      user.bio = bio;
    }

    // ----- avatar -----
    if (has('avatar')) {
      if (body.avatar && (typeof body.avatar !== 'string' || body.avatar.length > 60000 || !AVATAR_RE.test(body.avatar))) {
        return fail('Profile photo must be a small JPG, PNG or WebP image');
      }
      user.avatar = body.avatar || '';
    }
    if (has('avatarColor')) {
      if (!AVATAR_COLORS.includes(body.avatarColor)) return fail('Invalid avatar colour');
      user.avatarColor = body.avatarColor;
    }

    // ----- address -----
    if (has('address')) {
      const a = body.address || {};
      const clean = (v, max, label) => {
        const s = typeof v === 'string' ? v.trim() : '';
        if (s.length > max) throw new Error(label + ' is too long');
        return s;
      };
      try {
        user.address = {
          street: clean(a.street, 120, 'Street address'),
          city: clean(a.city, 60, 'City'),
          postalCode: clean(a.postalCode, 12, 'Postal code'),
          country: clean(a.country, 60, 'Country'),
        };
      } catch (e) {
        return fail(e.message);
      }
    }

    // ----- notification preferences -----
    if (has('preferences')) {
      const p = body.preferences || {};
      const current = user.preferences || {};
      user.preferences = {
        orderUpdates: typeof p.orderUpdates === 'boolean' ? p.orderUpdates : current.orderUpdates !== false,
        promotions: typeof p.promotions === 'boolean' ? p.promotions : !!current.promotions,
        newsletter: typeof p.newsletter === 'boolean' ? p.newsletter : !!current.newsletter,
      };
    }

    await user.save();
    res.json({ message: 'Profile updated', user: userResponse(user) });
  } catch (err) {
    if (err.code === 11000) return res.status(409).json({ message: 'That email is already used by another account' });
    next(err);
  }
});

// PUT /api/auth/password  (protected)
router.put('/password', protect, async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body || {};

    if (typeof currentPassword !== 'string' || typeof newPassword !== 'string' || !currentPassword || !newPassword) {
      return res.status(400).json({ message: 'Current and new password are required' });
    }
    if (newPassword.length < 6) {
      return res.status(400).json({ message: 'New password must be at least 6 characters' });
    }

    const user = await User.findById(req.user._id).select('+password');
    if (!user || !(await user.comparePassword(currentPassword))) {
      return res.status(401).json({ message: 'Current password is incorrect' });
    }
    if (currentPassword === newPassword) {
      return res.status(400).json({ message: 'New password must be different from the current one' });
    }

    user.password = newPassword; // hashed by the pre-save hook
    await user.save();
    res.json({ message: 'Password changed successfully' });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/auth/me  (protected) - permanently delete own account
router.delete('/me', protect, async (req, res, next) => {
  try {
    const { password } = req.body || {};
    if (typeof password !== 'string' || !password) {
      return res.status(400).json({ message: 'Enter your password to delete your account' });
    }

    const user = await User.findById(req.user._id).select('+password');
    if (!user || !(await user.comparePassword(password))) {
      return res.status(401).json({ message: 'Password is incorrect' });
    }
    if (user.role === 'admin') {
      return res.status(403).json({ message: 'Admin accounts cannot be deleted from here' });
    }

    await user.deleteOne();
    res.json({ message: 'Account deleted' });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
