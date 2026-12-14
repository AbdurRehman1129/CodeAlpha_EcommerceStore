const express = require('express');
const mongoose = require('mongoose');
const Product = require('../models/Product');
const { protect, requirePermission } = require('../middleware/auth');

const router = express.Router();

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const pickProductFields = (body) => {
  const fields = {};
  ['name', 'description', 'price', 'image', 'category', 'stock'].forEach((key) => {
    if (body[key] !== undefined) fields[key] = body[key];
  });
  return fields;
};

// GET /api/products?search=&category=&minPrice=&maxPrice=&sort=&page=&limit=
router.get('/', async (req, res, next) => {
  try {
    // Query params can be arrays/objects if someone crafts the URL; only accept plain strings
    const str = (v) => (typeof v === 'string' ? v : '');
    const search = str(req.query.search);
    const category = str(req.query.category);
    const minPrice = str(req.query.minPrice);
    const maxPrice = str(req.query.maxPrice);
    const sort = str(req.query.sort);
    const page = Math.max(parseInt(req.query.page) || 1, 1);
    const limit = Math.min(Math.max(parseInt(req.query.limit) || 12, 1), 50);

    const filter = {};

    if (search && search.trim()) {
      const regex = new RegExp(escapeRegex(search.trim()), 'i');
      filter.$or = [{ name: regex }, { description: regex }];
    }
    if (category && category.trim()) {
      filter.category = category.trim();
    }
    if (minPrice || maxPrice) {
      filter.price = {};
      if (minPrice && !isNaN(minPrice)) filter.price.$gte = Number(minPrice);
      if (maxPrice && !isNaN(maxPrice)) filter.price.$lte = Number(maxPrice);
      // Min bigger than max would always return nothing, so swap them
      if (filter.price.$gte !== undefined && filter.price.$lte !== undefined && filter.price.$gte > filter.price.$lte) {
        [filter.price.$gte, filter.price.$lte] = [filter.price.$lte, filter.price.$gte];
      }
      if (Object.keys(filter.price).length === 0) delete filter.price;
    }

    const sortOptions = {
      price_asc: { price: 1 },
      price_desc: { price: -1 },
      name: { name: 1 },
      newest: { createdAt: -1 },
    };
    const sortBy = sortOptions[sort] || sortOptions.newest;

    // Stable tie-breaker so pagination never repeats/skips items with equal sort values
    sortBy._id = 1;

    const total = await Product.countDocuments(filter);
    const products = await Product.find(filter)
      .sort(sortBy)
      .skip((page - 1) * limit)
      .limit(limit);

    res.json({ products, page, pages: Math.ceil(total / limit), total });
  } catch (err) {
    next(err);
  }
});

// GET /api/products/categories  (must be before /:id)
router.get('/categories', async (req, res, next) => {
  try {
    const categories = await Product.distinct('category');
    res.json({ categories: categories.sort() });
  } catch (err) {
    next(err);
  }
});

// GET /api/products/:id
router.get('/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).json({ message: 'Product not found' });
    }
    const product = await Product.findById(req.params.id);
    if (!product) return res.status(404).json({ message: 'Product not found' });
    res.json({ product });
  } catch (err) {
    next(err);
  }
});

// POST /api/products  (needs permission)
router.post('/', protect, requirePermission('products.create'), async (req, res, next) => {
  try {
    const data = pickProductFields(req.body);
    if (!data.name || data.price === undefined || !data.category) {
      return res.status(400).json({ message: 'Name, price and category are required' });
    }
    const product = await Product.create(data);
    res.status(201).json({ product });
  } catch (err) {
    if (err.name === 'ValidationError') {
      return res.status(400).json({ message: err.message });
    }
    next(err);
  }
});

// PUT /api/products/:id  (needs permission)
router.put('/:id', protect, requirePermission('products.edit'), async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).json({ message: 'Product not found' });
    }
    const product = await Product.findByIdAndUpdate(
      req.params.id,
      pickProductFields(req.body),
      { new: true, runValidators: true }
    );
    if (!product) return res.status(404).json({ message: 'Product not found' });
    res.json({ product });
  } catch (err) {
    if (err.name === 'ValidationError') {
      return res.status(400).json({ message: err.message });
    }
    next(err);
  }
});

// DELETE /api/products/:id  (needs permission)
router.delete('/:id', protect, requirePermission('products.delete'), async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).json({ message: 'Product not found' });
    }
    const product = await Product.findByIdAndDelete(req.params.id);
    if (!product) return res.status(404).json({ message: 'Product not found' });
    res.json({ message: 'Product deleted' });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
