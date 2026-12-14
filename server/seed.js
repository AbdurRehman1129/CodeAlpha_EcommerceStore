// Run with:  node seed.js
// Wipes the products collection, inserts sample products, makes sure the
// roles exist (Super Admin, Manager, ...) and creates the FIRST Super Admin account.
// After that, the Super Admin adds more staff and manages roles from the admin panel
// (Admin > Staff / Roles), so you normally never need to touch this file again.
// Defaults: admin@shop.com / admin123. Override with ADMIN_EMAIL and ADMIN_PASSWORD in .env
require('dotenv').config();
const dns = require('dns');
dns.setServers(['8.8.8.8', '1.1.1.1']);

const mongoose = require('mongoose');
const Product = require('./models/Product');
const User = require('./models/User');
const { ensureRoles } = require('./lib/bootstrap');

const img = (seed) => `https://picsum.photos/seed/${seed}/600/600`;

const products = [
  // Electronics
  { name: 'Wireless Bluetooth Headphones', description: 'Over-ear headphones with noise isolation and 30-hour battery life.', price: 59.99, category: 'Electronics', stock: 25, image: img('headphones') },
  { name: 'Smart Fitness Watch', description: 'Tracks steps, heart rate and sleep, with a bright AMOLED display.', price: 79.5, category: 'Electronics', stock: 18, image: img('smartwatch') },
  { name: 'Portable Power Bank 20000mAh', description: 'Fast-charging power bank with dual USB ports.', price: 29.99, category: 'Electronics', stock: 40, image: img('powerbank') },
  { name: 'Mechanical Gaming Keyboard', description: 'RGB backlit keyboard with tactile blue switches.', price: 49.0, category: 'Electronics', stock: 15, image: img('keyboard') },
  // Fashion
  { name: 'Classic Denim Jacket', description: 'Durable denim jacket with a comfortable regular fit.', price: 44.99, category: 'Fashion', stock: 20, image: img('denimjacket') },
  { name: 'Running Sneakers', description: 'Lightweight breathable sneakers built for daily runs.', price: 64.0, category: 'Fashion', stock: 30, image: img('sneakers') },
  { name: 'Leather Wallet', description: 'Slim genuine-leather wallet with six card slots.', price: 19.99, category: 'Fashion', stock: 50, image: img('wallet') },
  { name: 'Cotton Crew-Neck T-Shirt', description: 'Soft 100% cotton tee available in many colors.', price: 12.5, category: 'Fashion', stock: 80, image: img('tshirt') },
  // Home
  { name: 'Ceramic Coffee Mug Set', description: 'Set of four 350ml mugs, microwave and dishwasher safe.', price: 22.0, category: 'Home', stock: 35, image: img('mugs') },
  { name: 'LED Desk Lamp', description: 'Adjustable desk lamp with three brightness levels.', price: 24.99, category: 'Home', stock: 28, image: img('desklamp') },
  { name: 'Non-Stick Frying Pan', description: '28cm non-stick pan that works on all stovetops.', price: 27.5, category: 'Home', stock: 22, image: img('fryingpan') },
  // Books
  { name: 'Clean Code', description: 'A handbook of agile software craftsmanship by Robert C. Martin.', price: 34.0, category: 'Books', stock: 12, image: img('cleancode') },
  { name: 'The Pragmatic Programmer', description: 'Practical advice on becoming a better developer.', price: 36.5, category: 'Books', stock: 10, image: img('pragmatic') },
  // Sports
  { name: 'Yoga Mat', description: 'Non-slip 6mm yoga mat with carrying strap.', price: 18.99, category: 'Sports', stock: 45, image: img('yogamat') },
  { name: 'Adjustable Dumbbell Set', description: 'Pair of adjustable dumbbells, 2 to 12 kg each.', price: 89.0, category: 'Sports', stock: 8, image: img('dumbbells') },
  { name: 'Stainless Steel Water Bottle', description: 'Insulated 750ml bottle keeps drinks cold for 24 hours.', price: 16.0, category: 'Sports', stock: 60, image: img('waterbottle') },
];

(async () => {
  try {
    await mongoose.connect(process.env.MONGO_URI);
    console.log('MongoDB connected');

    await Product.deleteMany({});
    const inserted = await Product.insertMany(products);
    console.log(`Inserted ${inserted.length} products`);

    const superRole = await ensureRoles();

    const adminEmail = (process.env.ADMIN_EMAIL || 'admin@shop.com').toLowerCase();
    const adminPassword = process.env.ADMIN_PASSWORD || 'admin123';
    await User.deleteOne({ email: adminEmail });
    await User.create({
      name: 'Admin',
      email: adminEmail,
      password: adminPassword,
      role: 'admin',
      staffRole: superRole._id,
    });
    console.log('Super Admin ready: ' + adminEmail + ' / ' + (process.env.ADMIN_PASSWORD ? '(from .env)' : adminPassword));
  } catch (err) {
    console.error('Seed failed:', err.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
})();
