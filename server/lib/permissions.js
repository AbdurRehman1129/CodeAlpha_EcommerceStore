// Permission catalogue + helpers. Roles store lists of these keys.
// Add a new permission here and it shows up in the role editor automatically
// (the Super Admin role always receives every permission in this list).

const PERMISSION_GROUPS = [
  {
    key: 'products',
    label: 'Products',
    permissions: [
      { key: 'products.view', label: 'View products in admin' },
      { key: 'products.create', label: 'Add products' },
      { key: 'products.edit', label: 'Edit products' },
      { key: 'products.delete', label: 'Delete products' },
    ],
  },
  {
    key: 'orders',
    label: 'Orders',
    permissions: [
      { key: 'orders.view', label: 'View all orders' },
      { key: 'orders.update', label: 'Update order status / cancel orders' },
    ],
  },
  {
    key: 'customers',
    label: 'Customers',
    permissions: [{ key: 'customers.view', label: 'View customer list' }],
  },
  {
    key: 'users',
    label: 'Staff & accounts',
    permissions: [
      { key: 'users.view', label: 'View staff accounts' },
      { key: 'users.manage', label: 'Add staff, assign roles, suspend or delete accounts' },
    ],
  },
  {
    key: 'roles',
    label: 'Roles & permissions',
    permissions: [{ key: 'roles.manage', label: 'Create, edit and delete roles' }],
  },
];

const ALL_PERMISSIONS = PERMISSION_GROUPS.flatMap((g) => g.permissions.map((p) => p.key));

const isValidPermission = (key) => ALL_PERMISSIONS.includes(key);

// Roles created the first time the server starts (Super Admin always exists).
// Super Admin is locked; the others are normal roles the super admin can edit or delete.
const SUPER_ADMIN_SLUG = 'super-admin';
const DEFAULT_ROLES = [
  {
    slug: SUPER_ADMIN_SLUG,
    name: 'Super Admin',
    description: 'Store owner. Full access to everything, including staff and roles.',
    isSuperAdmin: true,
    permissions: ALL_PERMISSIONS,
  },
  {
    slug: 'manager',
    name: 'Manager',
    description: 'Runs the store day to day: products, orders and customers. Cannot manage staff or roles.',
    permissions: [
      'products.view', 'products.create', 'products.edit', 'products.delete',
      'orders.view', 'orders.update', 'customers.view',
    ],
  },
  {
    slug: 'product-manager',
    name: 'Product Manager',
    description: 'Manages the product catalogue only.',
    permissions: ['products.view', 'products.create', 'products.edit', 'products.delete'],
  },
  {
    slug: 'order-manager',
    name: 'Order Manager',
    description: 'Processes and ships orders.',
    permissions: ['orders.view', 'orders.update', 'customers.view'],
  },
  {
    slug: 'support',
    name: 'Support',
    description: 'Read-only access to orders and customers.',
    permissions: ['orders.view', 'customers.view'],
  },
];

// Works with a user whose `staffRole` has been populated.
// Customers (or staff whose role is missing) get no permissions.
function permissionsOf(user) {
  const role = user && user.role === 'admin' ? user.staffRole : null;
  if (!role || typeof role !== 'object' || !role.permissions) return [];
  if (role.isSuperAdmin) return ALL_PERMISSIONS.slice();
  return role.permissions.filter(isValidPermission);
}

const isSuperAdmin = (user) =>
  !!(user && user.role === 'admin' && user.staffRole && user.staffRole.isSuperAdmin);

// true when every permission in `needed` is in `held`
const isSubset = (needed, held) => needed.every((p) => held.includes(p));

module.exports = {
  PERMISSION_GROUPS,
  ALL_PERMISSIONS,
  DEFAULT_ROLES,
  SUPER_ADMIN_SLUG,
  isValidPermission,
  permissionsOf,
  isSuperAdmin,
  isSubset,
};
