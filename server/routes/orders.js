const express = require('express');
const mongoose = require('mongoose');
const Order = require('../models/Order');
const Product = require('../models/Product');
const { protect, adminOnly } = require('../middleware/auth');

const router = express.Router();

const STATUSES = ['Pending', 'Processing', 'Shipped', 'Delivered', 'Cancelled'];

// Put stock back if something fails halfway through an order
const restoreStock = (reserved) =>
  Promise.all(
    reserved.map((r) => Product.updateOne({ _id: r.id }, { $inc: { stock: r.qty } }))
  );

// POST /api/orders
// Body: { items: [{ productId, quantity }], shippingAddress: {...}, paymentMethod }
// Prices are always read from the database, never trusted from the client.
router.post('/', protect, async (req, res, next) => {
  const reserved = [];
  try {
    const { items, shippingAddress, paymentMethod } = req.body;

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ message: 'Order must contain at least one item' });
    }

    const requiredFields = ['fullName', 'phone', 'address', 'city'];
    if (
      !shippingAddress ||
      requiredFields.some((k) => !shippingAddress[k] || !String(shippingAddress[k]).trim())
    ) {
      return res.status(400).json({
        message: 'Shipping address needs fullName, phone, address and city',
      });
    }

    // Merge duplicate products and validate quantities
    const qtyById = new Map();
    for (const item of items) {
      const qty = Number(item.quantity);
      if (!mongoose.isValidObjectId(item.productId) || !Number.isInteger(qty) || qty < 1 || qty > 99) {
        return res.status(400).json({ message: 'Invalid product or quantity in items' });
      }
      const id = String(item.productId);
      qtyById.set(id, (qtyById.get(id) || 0) + qty);
    }

    const products = await Product.find({ _id: { $in: [...qtyById.keys()] } });
    if (products.length !== qtyById.size) {
      return res.status(404).json({ message: 'One or more products no longer exist' });
    }

    // Reserve stock one product at a time (atomic per product)
    const orderItems = [];
    let total = 0;
    for (const product of products) {
      const qty = qtyById.get(String(product._id));
      const updated = await Product.findOneAndUpdate(
        { _id: product._id, stock: { $gte: qty } },
        { $inc: { stock: -qty } }
      );
      if (!updated) {
        await restoreStock(reserved);
        return res.status(409).json({ message: `Not enough stock for "${product.name}"` });
      }
      reserved.push({ id: product._id, qty });
      orderItems.push({
        product: product._id,
        name: product.name,
        price: product.price,
        image: product.image,
        quantity: qty,
      });
      total += product.price * qty;
    }

    const order = await Order.create({
      user: req.user._id,
      items: orderItems,
      shippingAddress: {
        fullName: shippingAddress.fullName.trim(),
        phone: String(shippingAddress.phone).trim(),
        address: shippingAddress.address.trim(),
        city: shippingAddress.city.trim(),
        postalCode: shippingAddress.postalCode ? String(shippingAddress.postalCode).trim() : '',
      },
      paymentMethod: paymentMethod || 'Cash on Delivery',
      totalPrice: Math.round(total * 100) / 100,
    });

    res.status(201).json({ order });
  } catch (err) {
    await restoreStock(reserved).catch(() => {});
    next(err);
  }
});

// GET /api/orders/my  (current user's orders)
router.get('/my', protect, async (req, res, next) => {
  try {
    const orders = await Order.find({ user: req.user._id }).sort({ createdAt: -1 });
    res.json({ orders });
  } catch (err) {
    next(err);
  }
});

// GET /api/orders  (admin: all orders)
router.get('/', protect, adminOnly, async (req, res, next) => {
  try {
    const orders = await Order.find()
      .populate('user', 'name email')
      .sort({ createdAt: -1 });
    res.json({ orders });
  } catch (err) {
    next(err);
  }
});

// GET /api/orders/:id  (owner or admin)
router.get('/:id', protect, async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).json({ message: 'Order not found' });
    }
    const order = await Order.findById(req.params.id);
    if (!order) return res.status(404).json({ message: 'Order not found' });

    const isOwner = order.user.equals(req.user._id);
    if (!isOwner && req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Not allowed to view this order' });
    }
    res.json({ order });
  } catch (err) {
    next(err);
  }
});

// PUT /api/orders/:id/status  (admin)
router.put('/:id/status', protect, adminOnly, async (req, res, next) => {
  try {
    const { status } = req.body;
    if (!STATUSES.includes(status)) {
      return res.status(400).json({ message: `Status must be one of: ${STATUSES.join(', ')}` });
    }
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).json({ message: 'Order not found' });
    }
    const order = await Order.findByIdAndUpdate(req.params.id, { status }, { new: true });
    if (!order) return res.status(404).json({ message: 'Order not found' });
    res.json({ order });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
