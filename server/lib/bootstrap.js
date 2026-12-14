// Runs on every server start (and from seed.js). Safe to run repeatedly.
//  1. makes sure the locked Super Admin role exists (+ default roles on a fresh database)
//  2. upgrades old accounts: anyone who was `role: 'admin'` before roles existed
//     keeps full access by being linked to Super Admin
const Role = require('../models/Role');
const User = require('../models/User');
const { DEFAULT_ROLES, ALL_PERMISSIONS, SUPER_ADMIN_SLUG } = require('./permissions');

async function ensureRoles() {
  const fresh = (await Role.countDocuments()) === 0;

  let superRole = await Role.findOne({ isSuperAdmin: true });
  if (!superRole) {
    const def = DEFAULT_ROLES.find((r) => r.slug === SUPER_ADMIN_SLUG);
    superRole = await Role.create({ ...def });
  } else if (superRole.permissions.length !== ALL_PERMISSIONS.length) {
    superRole.permissions = ALL_PERMISSIONS;
    await superRole.save();
  }

  // Starter roles are only added once, so deleting one later doesn't bring it back
  if (fresh) {
    for (const def of DEFAULT_ROLES) {
      if (def.slug === SUPER_ADMIN_SLUG) continue;
      await Role.updateOne({ slug: def.slug }, { $setOnInsert: def }, { upsert: true });
    }
  }
  return superRole;
}

async function migrateLegacyAdmins(superRole) {
  const res = await User.updateMany(
    { role: 'admin', $or: [{ staffRole: null }, { staffRole: { $exists: false } }] },
    { $set: { staffRole: superRole._id } }
  );
  return res.modifiedCount || 0;
}

async function bootstrapAccess() {
  const superRole = await ensureRoles();
  const migrated = await migrateLegacyAdmins(superRole);
  if (migrated) console.log(`Access control: ${migrated} existing admin account(s) set to Super Admin`);
  return superRole;
}

module.exports = { bootstrapAccess, ensureRoles };
