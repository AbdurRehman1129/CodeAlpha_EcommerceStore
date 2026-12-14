// Safety net / recovery tool. Does NOT touch products or any other data.
//   node scripts/make-super-admin.js you@example.com            -> promote an existing account
//   node scripts/make-super-admin.js you@example.com "Name" pw  -> create a new Super Admin
// Handy on a live database (seed.js wipes products) or if every Super Admin got locked out.
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const dns = require('dns');
try { dns.setServers(['8.8.8.8', '1.1.1.1']); } catch (e) { /* ignore */ }

const mongoose = require('mongoose');
const User = require('../models/User');
const { ensureRoles } = require('../lib/bootstrap');

const [email, name, password] = process.argv.slice(2);

(async () => {
  if (!email) {
    console.error('Usage: node scripts/make-super-admin.js <email> [name password]');
    process.exit(1);
  }
  try {
    await mongoose.connect(process.env.MONGO_URI);
    const superRole = await ensureRoles();
    const clean = email.trim().toLowerCase();
    let user = await User.findOne({ email: clean });

    if (user) {
      user.role = 'admin';
      user.staffRole = superRole._id;
      user.active = true;
      await user.save();
      console.log('Promoted to Super Admin: ' + clean);
    } else {
      if (!name || !password) throw new Error('No account with that email. Add a name and password to create one.');
      await User.create({ name, email: clean, password, role: 'admin', staffRole: superRole._id });
      console.log('Created Super Admin: ' + clean);
    }
  } catch (err) {
    console.error('Failed:', err.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
})();
