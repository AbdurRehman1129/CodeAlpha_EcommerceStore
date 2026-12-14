const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { permissionsOf, isSuperAdmin } = require('../lib/permissions');

// Requires a valid "Authorization: Bearer <token>" header.
// Permissions are read from the database on every request, so changing a role,
// suspending or deleting an account takes effect immediately (no re-login needed).
exports.protect = async (req, res, next) => {
  try {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.split(' ')[1] : null;

    if (!token) {
      return res.status(401).json({ message: 'Not authorized, no token' });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.id).populate('staffRole');

    if (!user) {
      return res.status(401).json({ message: 'User no longer exists' });
    }
    if (user.active === false) {
      return res.status(403).json({ message: 'This account has been suspended. Contact the store owner.' });
    }

    req.user = user;
    req.permissions = permissionsOf(user);
    req.isSuperAdmin = isSuperAdmin(user);
    next();
  } catch (err) {
    return res.status(401).json({ message: 'Not authorized, token invalid or expired' });
  }
};

// Any staff member (kept for backwards compatibility). Prefer requirePermission().
exports.adminOnly = (req, res, next) => {
  if (req.user && req.user.role === 'admin' && req.permissions && req.permissions.length) return next();
  return res.status(403).json({ message: 'Admin access only' });
};

// Use after protect. Passes if the user holds ANY of the listed permissions.
exports.requirePermission = (...needed) => (req, res, next) => {
  const held = req.permissions || [];
  if (needed.some((p) => held.includes(p))) return next();
  return res.status(403).json({ message: "You don't have permission to do that" });
};

// Use after protect. Only the Super Admin role passes.
exports.superAdminOnly = (req, res, next) => {
  if (req.isSuperAdmin) return next();
  return res.status(403).json({ message: 'Only a Super Admin can do that' });
};
