const mongoose = require('mongoose');
const { isValidPermission } = require('../lib/permissions');

const roleSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 40 },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    description: { type: String, default: '', trim: true, maxlength: 200 },
    permissions: {
      type: [String],
      default: [],
      validate: {
        validator: (arr) => arr.every(isValidPermission),
        message: 'Unknown permission in role',
      },
    },
    // The one locked role that always has every permission and cannot be edited or deleted
    isSuperAdmin: { type: Boolean, default: false },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Role', roleSchema);
