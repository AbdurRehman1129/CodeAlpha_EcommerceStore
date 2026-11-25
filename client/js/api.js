/* Shared helpers used by every page: API calls, auth, cart, navbar, toasts */

window.PLACEHOLDER =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600"><rect width="100%" height="100%" fill="#e5e7eb"/><text x="50%" y="50%" fill="#9ca3af" font-family="Arial" font-size="32" text-anchor="middle" dominant-baseline="middle">No image</text></svg>'
  );

/* ---------- small utilities ---------- */
function esc(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

function money(n) {
  return '$' + Number(n).toFixed(2);
}

function formatDate(iso) {
  return new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

function shortId(id) {
  return String(id).slice(-8).toUpperCase();
}

function statusBadge(status) {
  return '<span class="status status-' + esc(String(status).toLowerCase()) + '">' + esc(status) + '</span>';
}

function debounce(fn, ms) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), ms);
  };
}

/* ---------- API ---------- */
async function api(path, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  const token = localStorage.getItem('token');
  if (token) headers.Authorization = 'Bearer ' + token;

  let res;
  try {
    res = await fetch('/api' + path, { ...options, headers });
  } catch (err) {
    throw new Error('Cannot reach the server. Is it running?');
  }

  let data = {};
  try { data = await res.json(); } catch (err) { /* empty body */ }

  if (!res.ok) {
    // Token expired or invalid on a protected request: clear it and send the user to log in
    if (res.status === 401 && token && !path.startsWith('/auth/')) {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      const here = window.location.pathname.split('/').pop() || 'index.html';
      window.location.href = 'login.html?next=' + encodeURIComponent(here);
      throw new Error('Your session expired. Please log in again.');
    }
    throw new Error(data.message || 'Request failed (' + res.status + ')');
  }
  return data;
}

/* ---------- auth state ---------- */
function getUser() {
  try { return JSON.parse(localStorage.getItem('user')); } catch (err) { return null; }
}

function saveSession(data) {
  localStorage.setItem('token', data.token);
  localStorage.setItem('user', JSON.stringify(data.user));
}

// Call at the top of pages that need a logged-in user (e.g. checkout)
function requireLogin() {
  if (localStorage.getItem('token')) return true;
  const here = window.location.pathname.split('/').pop() || 'index.html';
  window.location.replace('login.html?next=' + encodeURIComponent(here));
  return false;
}

function logout() {
  localStorage.removeItem('token');
  localStorage.removeItem('user');
  window.location.href = 'index.html';
}

/* ---------- cart (stored in localStorage) ---------- */
const CART_KEY = 'cart';

function getCart() {
  try { return JSON.parse(localStorage.getItem(CART_KEY)) || []; } catch (err) { return []; }
}

function saveCart(cart) {
  localStorage.setItem(CART_KEY, JSON.stringify(cart));
  updateCartBadge();
}

function cartCount() {
  return getCart().reduce((sum, item) => sum + item.quantity, 0);
}

function updateCartBadge() {
  const badge = document.getElementById('cart-badge');
  if (!badge) return;
  const n = cartCount();
  badge.textContent = n;
  badge.style.display = n ? 'inline-flex' : 'none';
}

function addToCart(product, qty = 1) {
  if (product.stock <= 0) {
    toast('This product is out of stock', 'error');
    return false;
  }
  const cart = getCart();
  const existing = cart.find((i) => i.productId === product._id);
  const current = existing ? existing.quantity : 0;

  if (current + qty > Math.min(product.stock, 99)) {
    toast('Only ' + product.stock + ' in stock', 'error');
    return false;
  }

  if (existing) {
    existing.quantity += qty;
    existing.stock = product.stock;
    existing.price = product.price;
  } else {
    cart.push({
      productId: product._id,
      name: product.name,
      price: product.price,
      image: product.image,
      stock: product.stock,
      quantity: qty,
    });
  }
  saveCart(cart);
  toast('Added "' + product.name + '" to cart');
  return true;
}

/* ---------- toast notifications ---------- */
function toast(message, type = 'success') {
  let box = document.getElementById('toast-box');
  if (!box) {
    box = document.createElement('div');
    box.id = 'toast-box';
    document.body.appendChild(box);
  }
  const el = document.createElement('div');
  el.className = 'toast ' + type;
  el.textContent = message;
  box.appendChild(el);
  setTimeout(() => el.classList.add('show'), 10);
  setTimeout(() => {
    el.classList.remove('show');
    setTimeout(() => el.remove(), 300);
  }, 2500);
}

/* ---------- product card (used on listing + related products) ---------- */
function productCardHTML(p) {
  const out = p.stock <= 0;
  const low = p.stock > 0 && p.stock <= 5;
  const tag = out
    ? '<span class="tag tag-out">Out of stock</span>'
    : low ? '<span class="tag tag-low">Only ' + esc(p.stock) + ' left</span>' : '';

  return (
    '<article class="card">' +
      '<a href="product.html?id=' + esc(p._id) + '" class="card-img">' +
        '<img src="' + esc(p.image || window.PLACEHOLDER) + '" alt="' + esc(p.name) + '" loading="lazy" ' +
        'onerror="this.onerror=null;this.src=window.PLACEHOLDER">' + tag +
      '</a>' +
      '<div class="card-body">' +
        '<span class="card-cat">' + esc(p.category) + '</span>' +
        '<h3 class="card-title"><a href="product.html?id=' + esc(p._id) + '">' + esc(p.name) + '</a></h3>' +
        '<div class="card-foot">' +
          '<span class="price">' + money(p.price) + '</span>' +
          '<button class="btn btn-primary btn-sm" data-add="' + esc(p._id) + '"' + (out ? ' disabled' : '') + '>' +
            (out ? 'Sold out' : 'Add to cart') + '</button>' +
        '</div>' +
      '</div>' +
    '</article>'
  );
}

// One click listener per container; lookup(id) must return the product object
function bindAddToCart(container, lookup) {
  container.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-add]');
    if (!btn) return;
    const product = lookup(btn.dataset.add);
    if (product) addToCart(product, 1);
  });
}

/* ---------- navbar ---------- */
function renderNavbar() {
  const el = document.getElementById('navbar');
  if (!el) return;
  const user = getUser();
  const firstName = user && user.name ? user.name.split(' ')[0] : '';

  el.innerHTML =
    '<div class="container nav-inner">' +
      '<a class="logo" href="index.html">Code<span>Shop</span></a>' +
      '<nav class="nav-links">' +
        '<a href="index.html">Shop</a>' +
        '<a href="cart.html" class="cart-link">Cart <span id="cart-badge" class="badge">0</span></a>' +
        (user
          ? (user.role === 'admin' ? '<a href="admin.html">Admin</a>' : '') + '<a href="orders.html">My Orders</a><span class="nav-user">Hi, ' + esc(firstName) + '</span>' +
            '<button id="logout-btn" class="btn btn-ghost btn-sm">Logout</button>'
          : '<a href="login.html">Login</a><a href="register.html" class="btn btn-primary btn-sm">Sign up</a>') +
      '</nav>' +
    '</div>';

  const logoutBtn = document.getElementById('logout-btn');
  if (logoutBtn) logoutBtn.addEventListener('click', logout);
  updateCartBadge();
}

function initPage() {
  renderNavbar();
  const year = document.getElementById('year');
  if (year) year.textContent = new Date().getFullYear();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initPage);
} else {
  initPage();
}
