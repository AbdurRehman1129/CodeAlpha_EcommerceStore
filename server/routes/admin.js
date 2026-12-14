// Staff, role and customer management ("Settings > Users and permissions" in Shopify terms).
//
// Safety rules enforced here (not only in the UI):
//  - you can't change, suspend or delete your own account from this screen
//  - only a Super Admin can create/modify Super Admins or reset someone's password
//  - everyone else can only hand out roles / permissions they hold themselves
//    (no privilege escalation) and can't touch accounts that outrank them
//  - the Super Admin role is locked, and the last active Super Admin can't be removed
const express = require('express');
const mongoose = require('mongoose');
const User = require('../models/User');
const Role = require('../models/Role');
const Order = require('../models/Order');
const { protect, requirePermission } = require('../middleware/auth');
const {
  PERMISSION_GROUPS,
  isValidPermission,
  permissionsOf,
  isSubset,
} = require('../lib/permissions');

const router = express.Router();
router.use(protect);

const EMAIL_RE = /^\S+@\S+\.\S+$/;
const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const slugify = (s) => s.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const bad = (res, message, status = 400) => res.status(status).json({ message });
const validId = (id) => mongoose.isValidObjectId(id);

/* ---------------- helpers ---------------- */
const roleResponse = (role, userCount) => ({
  id: role._id,
  name: role.name,
  slug: role.slug,
  description: role.description || '',
  permissions: role.isSuperAdmin ? PERMISSION_GROUPS.flatMap((g) => g.permissions.map((p) => p.key)) : role.permissions,
  isSuperAdmin: !!role.isSuperAdmin,
  userCount: userCount || 0,
});

const userRow = (u, stats) => ({
  id: u._id,
  name: u.name,
  email: u.email,
  type: u.role === 'admin' ? 'staff' : 'customer',
  staffRole: u.role === 'admin' && u.staffRole && u.staffRole.name
    ? { id: u.staffRole._id, name: u.staffRole.name, isSuperAdmin: !!u.staffRole.isSuperAdmin }
    : null,
  active: u.active !== false,
  createdAt: u.createdAt,
  orders: stats ? stats.orders : undefined,
  spent: stats ? Math.round(stats.spent * 100) / 100 : undefined,
});

const userIsSuper = (u) => !!(u && u.role === 'admin' && u.staffRole && u.staffRole.isSuperAdmin);

// Can the acting user hand out this role?
const canAssignRole = (req, role) => {
  if (req.isSuperAdmin) return true;
  if (role.isSuperAdmin) return false;
  return isSubset(role.permissions, req.permissions);
};

// Can the acting user change this existing account?
const canManageTarget = (req, target) => {
  if (target.role !== 'admin') return true; // customers
  if (req.isSuperAdmin) return true;
  if (userIsSuper(target)) return false;
  return isSubset(permissionsOf(target), req.permissions);
};

const otherActiveSuperAdmins = async (excludeId) => {
  const superRole = await Role.findOne({ isSuperAdmin: true }).select('_id');
  if (!superRole) return 0;
  return User.countDocuments({
    role: 'admin',
    staffRole: superRole._id,
    active: { $ne: false },
    _id: { $ne: excludeId },
  });
};

const isSelf = (req, id) => String(req.user._id) === String(id);

/* ---------------- permission catalogue ---------------- */
router.get('/permissions', requirePermission('roles.manage', 'users.manage', 'users.view'), (req, res) => {
  res.json({ groups: PERMISSION_GROUPS });
});

/* ---------------- roles ---------------- */
router.get('/roles', requirePermission('roles.manage', 'users.manage', 'users.view'), async (req, res, next) => {
  try {
    const roles = await Role.find().sort({ isSuperAdmin: -1, name: 1 });
    const counts = await User.aggregate([
      { $match: { role: 'admin', staffRole: { $ne: null } } },
      { $group: { _id: '$staffRole', n: { $sum: 1 } } },
    ]);
    const byRole = new Map(counts.map((c) => [String(c._id), c.n]));
    res.json({ roles: roles.map((r) => roleResponse(r, byRole.get(String(r._id)))) });
  } catch (err) { next(err); }
});

// Validates the shared body of create / update. Returns { error } or { name, description, permissions }.
function readRoleBody(req, body, { partial }) {
  const out = {};
  if (!partial || 'name' in body) {
    if (typeof body.name !== 'string' || body.name.trim().length < 2 || body.name.trim().length > 40) {
      return { error: 'Role name must be between 2 and 40 characters' };
    }
    out.name = body.name.trim();
  }
  if ('description' in body) {
    const d = typeof body.description === 'string' ? body.description.trim() : '';
    if (d.length > 200) return { error: 'Description can be at most 200 characters' };
    out.description = d;
  }
  if (!partial || 'permissions' in body) {
    if (!Array.isArray(body.permissions) || !body.permissions.every((p) => typeof p === 'string' && isValidPermission(p))) {
      return { error: 'Permissions must be a list of valid permission keys' };
    }
    out.permissions = [...new Set(body.permissions)];
    if (!req.isSuperAdmin && !isSubset(out.permissions, req.permissions)) {
      return { error: "You can only give a role permissions that you have yourself", status: 403 };
    }
  }
  return out;
}

router.post('/roles', requirePermission('roles.manage'), async (req, res, next) => {
  try {
    const data = readRoleBody(req, req.body || {}, { partial: false });
    if (data.error) return bad(res, data.error, data.status);
    const slug = slugify(data.name);
    if (!slug) return bad(res, 'Role name must contain letters or numbers');
    if (await Role.findOne({ slug })) return bad(res, 'A role with that name already exists', 409);
    const role = await Role.create({ ...data, slug });
    res.status(201).json({ role: roleResponse(role, 0) });
  } catch (err) {
    if (err.code === 11000) return bad(res, 'A role with that name already exists', 409);
    next(err);
  }
});

router.put('/roles/:id', requirePermission('roles.manage'), async (req, res, next) => {
  try {
    if (!validId(req.params.id)) return bad(res, 'Role not found', 404);
    const role = await Role.findById(req.params.id);
    if (!role) return bad(res, 'Role not found', 404);
    if (role.isSuperAdmin) return bad(res, 'The Super Admin role is locked and cannot be changed', 403);
    // Don't let someone edit a role that is more powerful than they are
    if (!req.isSuperAdmin && !isSubset(role.permissions, req.permissions)) {
      return bad(res, "You can't edit a role with permissions you don't have", 403);
    }

    const data = readRoleBody(req, req.body || {}, { partial: true });
    if (data.error) return bad(res, data.error, data.status);

    if (data.name && data.name !== role.name) {
      const slug = slugify(data.name);
      if (!slug) return bad(res, 'Role name must contain letters or numbers');
      if (await Role.findOne({ slug, _id: { $ne: role._id } })) return bad(res, 'A role with that name already exists', 409);
      role.slug = slug;
    }
    Object.assign(role, data);
    await role.save();
    const userCount = await User.countDocuments({ role: 'admin', staffRole: role._id });
    res.json({ role: roleResponse(role, userCount) });
  } catch (err) {
    if (err.code === 11000) return bad(res, 'A role with that name already exists', 409);
    next(err);
  }
});

router.delete('/roles/:id', requirePermission('roles.manage'), async (req, res, next) => {
  try {
    if (!validId(req.params.id)) return bad(res, 'Role not found', 404);
    const role = await Role.findById(req.params.id);
    if (!role) return bad(res, 'Role not found', 404);
    if (role.isSuperAdmin) return bad(res, 'The Super Admin role cannot be deleted', 403);
    if (!req.isSuperAdmin && !isSubset(role.permissions, req.permissions)) {
      return bad(res, "You can't delete a role with permissions you don't have", 403);
    }
    const inUse = await User.countDocuments({ role: 'admin', staffRole: role._id });
    if (inUse) return bad(res, `${inUse} staff member(s) still have this role. Move them to another role first.`, 409);
    await role.deleteOne();
    res.json({ message: 'Role deleted' });
  } catch (err) { next(err); }
});

/* ---------------- users ---------------- */
// GET /api/admin/users?type=staff|customer&search=&page=&limit=
router.get('/users', async (req, res, next) => {
  try {
    const type = req.query.type === 'customer' ? 'customer' : 'staff';
    const needed = type === 'staff' ? ['users.view', 'users.manage'] : ['customers.view', 'users.manage'];
    if (!needed.some((p) => req.permissions.includes(p))) {
      return bad(res, "You don't have permission to do that", 403);
    }

    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const page = Math.max(parseInt(req.query.page) || 1, 1);
    const limit = Math.min(Math.max(parseInt(req.query.limit) || 20, 1), 50);

    const filter = { role: type === 'staff' ? 'admin' : 'user' };
    if (search) {
      const rx = new RegExp(escapeRegex(search), 'i');
      filter.$or = [{ name: rx }, { email: rx }];
    }

    const total = await User.countDocuments(filter);
    const users = await User.find(filter)
      .populate('staffRole')
      .sort({ createdAt: -1, _id: 1 })
      .skip((page - 1) * limit)
      .limit(limit);

    let statsById = new Map();
    if (type === 'customer' && users.length) {
      const agg = await Order.aggregate([
        { $match: { user: { $in: users.map((u) => u._id) } } },
        { $group: {
            _id: '$user',
            orders: { $sum: 1 },
            spent: { $sum: { $cond: [{ $eq: ['$status', 'Cancelled'] }, 0, '$totalPrice'] } },
        } },
      ]);
      statsById = new Map(agg.map((a) => [String(a._id), a]));
    }

    res.json({
      users: users.map((u) => userRow(u, type === 'customer' ? (statsById.get(String(u._id)) || { orders: 0, spent: 0 }) : null)),
      page,
      pages: Math.ceil(total / limit),
      total,
    });
  } catch (err) { next(err); }
});

// POST /api/admin/users  - create a staff account
router.post('/users', requirePermission('users.manage'), async (req, res, next) => {
  try {
    const { name, email, password, roleId } = req.body || {};
    if (typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 60) {
      return bad(res, 'Name must be between 2 and 60 characters');
    }
    if (typeof email !== 'string' || !EMAIL_RE.test(email.trim())) return bad(res, 'Please enter a valid email address');
    if (typeof password !== 'string' || password.length < 6) return bad(res, 'Password must be at least 6 characters');
    if (typeof roleId !== 'string' || !validId(roleId)) return bad(res, 'Choose a role for this staff member');

    const role = await Role.findById(roleId);
    if (!role) return bad(res, 'Role not found', 404);
    if (!canAssignRole(req, role)) return bad(res, "You can't assign a role with more access than you have", 403);

    if (await User.findOne({ email: email.trim().toLowerCase() })) {
      return bad(res, 'That email already has an account. Find them in Customers and use "Make staff".', 409);
    }

    const user = await User.create({
      name: name.trim(),
      email: email.trim(),
      password,
      role: 'admin',
      staffRole: role._id,
    });
    user.staffRole = role;
    res.status(201).json({ user: userRow(user) });
  } catch (err) {
    if (err.code === 11000) return bad(res, 'That email already has an account', 409);
    next(err);
  }
});

// PUT /api/admin/users/:id
// Body (all optional): roleId (string = make/keep staff with this role, null = back to customer),
//                      active (boolean), newPassword (Super Admin only)
router.put('/users/:id', requirePermission('users.manage'), async (req, res, next) => {
  try {
    if (!validId(req.params.id)) return bad(res, 'User not found', 404);
    const body = req.body || {};
    const has = (k) => Object.prototype.hasOwnProperty.call(body, k);

    const target = await User.findById(req.params.id).select('+password').populate('staffRole');
    if (!target) return bad(res, 'User not found', 404);

    if (isSelf(req, target._id)) return bad(res, "You can't change your own role or status. Ask another Super Admin.", 403);
    if (!canManageTarget(req, target)) return bad(res, "You can't change an account with more access than you have", 403);

    const targetIsSuper = userIsSuper(target);
    let losingSuper = false;

    // ----- role -----
    if (has('roleId')) {
      if (body.roleId === null) {
        if (target.role === 'admin') {
          losingSuper = targetIsSuper;
          target.role = 'user';
          target.staffRole = null;
        }
      } else {
        if (typeof body.roleId !== 'string' || !validId(body.roleId)) return bad(res, 'Role not found', 404);
        const role = await Role.findById(body.roleId);
        if (!role) return bad(res, 'Role not found', 404);
        if (!canAssignRole(req, role)) return bad(res, "You can't assign a role with more access than you have", 403);
        losingSuper = targetIsSuper && !role.isSuperAdmin;
        target.role = 'admin';
        target.staffRole = role._id;
      }
    }

    // ----- suspend / reactivate -----
    if (has('active')) {
      if (typeof body.active !== 'boolean') return bad(res, 'active must be true or false');
      if (!body.active && targetIsSuper) losingSuper = true;
      target.active = body.active;
    }

    // ----- password reset -----
    if (has('newPassword')) {
      if (!req.isSuperAdmin) return bad(res, 'Only a Super Admin can reset another account\'s password', 403);
      if (typeof body.newPassword !== 'string' || body.newPassword.length < 6) return bad(res, 'Password must be at least 6 characters');
      target.password = body.newPassword; // hashed by the pre-save hook
    }

    if (losingSuper && (await otherActiveSuperAdmins(target._id)) === 0) {
      return bad(res, 'There must always be at least one active Super Admin', 400);
    }

    await target.save();
    await target.populate('staffRole');
    res.json({ user: userRow(target) });
  } catch (err) { next(err); }
});

// DELETE /api/admin/users/:id
router.delete('/users/:id', requirePermission('users.manage'), async (req, res, next) => {
  try {
    if (!validId(req.params.id)) return bad(res, 'User not found', 404);
    const target = await User.findById(req.params.id).populate('staffRole');
    if (!target) return bad(res, 'User not found', 404);

    if (isSelf(req, target._id)) return bad(res, "You can't delete your own account here", 403);
    if (!canManageTarget(req, target)) return bad(res, "You can't delete an account with more access than you have", 403);
    if (userIsSuper(target) && (await otherActiveSuperAdmins(target._id)) === 0) {
      return bad(res, 'There must always be at least one active Super Admin', 400);
    }

    await target.deleteOne(); // past orders stay on record (shown as "Deleted user")
    res.json({ message: 'Account deleted' });
  } catch (err) { next(err); }
});

module.exports = router;
