const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const AVATAR_COLORS = ['indigo', 'sunset', 'ocean', 'forest', 'rose', 'amber', 'violet', 'slate'];

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    password: { type: String, required: true, minlength: 6, select: false },
    // 'user' = customer, 'admin' = staff member (what they may do is decided by staffRole)
    role: { type: String, enum: ['user', 'admin'], default: 'user' },
    staffRole: { type: mongoose.Schema.Types.ObjectId, ref: 'Role', default: null },
    // false = suspended: cannot log in and existing tokens stop working immediately
    active: { type: Boolean, default: true },

    /* ---------- profile ---------- */
    phone: { type: String, default: '', trim: true },
    dateOfBirth: { type: Date, default: null },
    gender: { type: String, enum: ['', 'male', 'female', 'other', 'prefer-not'], default: '' },
    bio: { type: String, default: '', trim: true, maxlength: 200 },

    // Profile photo is stored as a small (resized) data URL; avatarColor is the fallback gradient
    avatar: { type: String, default: '' },
    avatarColor: { type: String, enum: AVATAR_COLORS, default: 'indigo' },

    address: {
      street: { type: String, default: '', trim: true },
      city: { type: String, default: '', trim: true },
      postalCode: { type: String, default: '', trim: true },
      country: { type: String, default: '', trim: true },
    },

    preferences: {
      orderUpdates: { type: Boolean, default: true },
      promotions: { type: Boolean, default: false },
      newsletter: { type: Boolean, default: false },
    },
  },
  { timestamps: true }
);

// Hash the password before saving
userSchema.pre('save', async function (next) {
  if (!this.isModified('password')) return next();
  this.password = await bcrypt.hash(this.password, 10);
  next();
});

userSchema.methods.comparePassword = function (plainPassword) {
  return bcrypt.compare(plainPassword, this.password);
};

module.exports = mongoose.model('User', userSchema);
module.exports.AVATAR_COLORS = AVATAR_COLORS;
