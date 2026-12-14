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
  const changed = badge.textContent !== String(n);
  badge.textContent = n;
  badge.style.display = n ? 'inline-flex' : 'none';
  if (changed && n) {
    // restart the little "pop" animation
    badge.classList.remove('pop');
    void badge.offsetWidth;
    badge.classList.add('pop');
  }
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

/* ---------- in-page dialogs (replace the browser's confirm() / prompt()) ---------- */
// confirmDialog('Delete it?', { title, confirmText, danger })  -> Promise<boolean>
// promptDialog('New password', { title, confirmText, type, placeholder, validate })  -> Promise<string|null>
function openDialog({ title, message, confirmText, cancelText, danger, input }) {
  return new Promise((resolve) => {
    const previous = document.activeElement;
    const overlay = document.createElement('div');
    overlay.className = 'dlg-overlay';
    overlay.innerHTML =
      '<div class="dlg" role="alertdialog" aria-modal="true" aria-labelledby="dlg-title" aria-describedby="dlg-msg">' +
        '<h3 id="dlg-title"></h3><p id="dlg-msg"></p>' +
        (input ? '<input class="dlg-input" autocomplete="off"><div class="dlg-error" role="alert" hidden></div>' : '') +
        '<div class="dlg-actions"><button type="button" class="btn btn-ghost" data-cancel></button>' +
        '<button type="button" class="btn ' + (danger ? 'btn-solid-danger' : 'btn-primary') + '" data-ok></button></div>' +
      '</div>';
    // text is set via textContent so nothing from the page can inject HTML
    overlay.querySelector('#dlg-title').textContent = title;
    overlay.querySelector('#dlg-msg').textContent = message || '';
    overlay.querySelector('[data-cancel]').textContent = cancelText;
    overlay.querySelector('[data-ok]').textContent = confirmText;
    if (!message) overlay.querySelector('#dlg-msg').hidden = true;

    const field = overlay.querySelector('.dlg-input');
    const err = overlay.querySelector('.dlg-error');
    if (field) { field.type = input.type || 'text'; field.placeholder = input.placeholder || ''; }

    const close = (result) => {
      document.removeEventListener('keydown', onKey, true);
      overlay.classList.remove('show');
      setTimeout(() => overlay.remove(), 150);
      document.body.classList.remove('dlg-open');
      if (previous && previous.focus) previous.focus();
      resolve(result);
    };
    const submit = () => {
      if (!field) return close(true);
      const msg = input.validate ? input.validate(field.value) : null;
      if (msg) { err.textContent = msg; err.hidden = false; field.focus(); return; }
      close(field.value);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); close(field ? null : false); }
      else if (e.key === 'Enter' && e.target.tagName !== 'BUTTON') { e.preventDefault(); submit(); }
      else if (e.key === 'Tab') { // keep focus inside the dialog
        const f = [...overlay.querySelectorAll('input, button')];
        const first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    overlay.querySelector('[data-ok]').addEventListener('click', submit);
    overlay.querySelector('[data-cancel]').addEventListener('click', () => close(field ? null : false));
    overlay.addEventListener('mousedown', (e) => { if (e.target === overlay) close(field ? null : false); });
    document.addEventListener('keydown', onKey, true);

    document.body.appendChild(overlay);
    document.body.classList.add('dlg-open');
    requestAnimationFrame(() => overlay.classList.add('show'));
    (field || overlay.querySelector(danger ? '[data-cancel]' : '[data-ok]')).focus();
  });
}

function confirmDialog(message, opts = {}) {
  return openDialog({
    title: opts.title || 'Are you sure?',
    message,
    confirmText: opts.confirmText || 'Confirm',
    cancelText: opts.cancelText || 'Cancel',
    danger: !!opts.danger,
  });
}

function promptDialog(message, opts = {}) {
  return openDialog({
    title: opts.title || 'Enter a value',
    message,
    confirmText: opts.confirmText || 'Save',
    cancelText: opts.cancelText || 'Cancel',
    danger: !!opts.danger,
    input: { type: opts.type, placeholder: opts.placeholder, validate: opts.validate },
  });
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

// Brief "Added" confirmation on the button that was clicked
function flashAdded(btn) {
  if (btn.dataset.busy) return;
  btn.dataset.busy = '1';
  const label = btn.textContent;
  btn.textContent = '\u2713 Added';
  btn.classList.add('is-added');
  setTimeout(() => {
    btn.textContent = label;
    btn.classList.remove('is-added');
    delete btn.dataset.busy;
  }, 1100);
}

// One click listener per container; lookup(id) must return the product object
function bindAddToCart(container, lookup) {
  container.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-add]');
    if (!btn) return;
    const product = lookup(btn.dataset.add);
    if (product && addToCart(product, 1)) { flashAdded(btn); flyToCart(btn); }
  });
}

/* ---------- avatar ---------- */
function initials(name) {
  const parts = String(name || '?').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  return ((parts[0][0] || '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
}

// size: 'sm' | 'md' | 'xl'  (styles live in style.css)
function avatarHTML(user, size) {
  user = user || {};
  const cls = 'avatar av-' + esc(user.avatarColor || 'indigo') + ' avatar-' + (size || 'sm');
  if (user.avatar) {
    return '<span class="' + cls + '"><img src="' + esc(user.avatar) + '" alt=""></span>';
  }
  return '<span class="' + cls + '">' + esc(initials(user.name)) + '</span>';
}

// Save a fresh user object (e.g. after a profile update) and redraw the navbar
function updateStoredUser(user) {
  localStorage.setItem('user', JSON.stringify(user));
  renderNavbar();
}

/* ---------- navbar ---------- */
function renderNavbar() {
  const el = document.getElementById('navbar');
  if (!el) return;
  const user = getUser();
  const firstName = user && user.name ? user.name.split(' ')[0] : '';

  const userMenu = user
    ? '<div class="user-menu" id="user-menu">' +
        '<button type="button" class="user-chip" id="user-chip" aria-haspopup="true" aria-expanded="false">' +
          avatarHTML(user, 'sm') +
          '<span class="user-chip-name">' + esc(firstName) + '</span>' +
          '<svg class="chev" width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M2 4l4 4 4-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
        '</button>' +
        '<div class="user-dropdown" id="user-dropdown" role="menu">' +
          '<div class="ud-head">' + avatarHTML(user, 'md') +
            '<div class="ud-who"><strong>' + esc(user.name) + '</strong><span>' + esc(user.email) + '</span></div></div>' +
          '<a href="profile.html" role="menuitem"><i>&#128100;</i> My Profile</a>' +
          '<a href="profile.html#security" role="menuitem"><i>&#128274;</i> Password &amp; security</a>' +
          '<a href="orders.html" role="menuitem"><i>&#128230;</i> My Orders</a>' +
          (user.role === 'admin' ? '<a href="admin.html" role="menuitem"><i>&#9881;</i> Admin panel</a>' : '') +
          '<button type="button" id="logout-btn" role="menuitem" class="ud-logout"><i>&#8617;</i> Logout</button>' +
        '</div>' +
      '</div>'
    : '';

  el.innerHTML =
    '<div class="container nav-inner">' +
      '<a class="logo" href="index.html">Code<span>Shop</span></a>' +
      '<nav class="nav-links">' +
        '<a href="index.html">Shop</a>' +
        '<a href="cart.html" class="cart-link">Cart <span id="cart-badge" class="badge">0</span></a>' +
        (user
          ? '<a href="orders.html">My Orders</a>' + userMenu
          : '<a href="login.html">Login</a><a href="register.html" class="btn btn-primary btn-sm">Sign up</a>') +
      '</nav>' +
    '</div>';

  const logoutBtn = document.getElementById('logout-btn');
  if (logoutBtn) logoutBtn.addEventListener('click', logout);

  // dropdown open / close
  const menu = document.getElementById('user-menu');
  if (menu) {
    const chip = document.getElementById('user-chip');
    const setOpen = (open) => {
      menu.classList.toggle('open', open);
      chip.setAttribute('aria-expanded', open ? 'true' : 'false');
    };
    chip.addEventListener('click', (e) => { e.stopPropagation(); setOpen(!menu.classList.contains('open')); });
    document.addEventListener('click', (e) => { if (!menu.contains(e.target)) setOpen(false); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setOpen(false); });
  }
  updateCartBadge();
}

/* ---------- extra motion effects (all skipped when the user prefers reduced motion) ---------- */
const REDUCED_MOTION = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// A copy of the product image "flies" into the cart link
function flyToCart(btn) {
  if (REDUCED_MOTION || !btn.animate) return;
  const cartLink = document.querySelector('.cart-link');
  const card = btn.closest('.card, .detail-info, .cart-item');
  const scope = card && card.classList.contains('detail-info') ? document.querySelector('.detail-img') : card;
  const img = scope && scope.querySelector('img');
  if (!cartLink || !img) return;
  const from = img.getBoundingClientRect();
  const to = cartLink.getBoundingClientRect();
  const ghost = img.cloneNode(false);
  ghost.removeAttribute('loading');
  Object.assign(ghost.style, {
    position: 'fixed', left: from.left + 'px', top: from.top + 'px', width: from.width + 'px', height: from.height + 'px',
    objectFit: 'cover', borderRadius: '12px', zIndex: 1000, pointerEvents: 'none', margin: 0,
  });
  document.body.appendChild(ghost);
  const dx = to.left + to.width / 2 - (from.left + from.width / 2);
  const dy = to.top + to.height / 2 - (from.top + from.height / 2);
  const anim = ghost.animate(
    [{ transform: 'translate(0,0) scale(1)', opacity: 0.95 }, { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(0.05)', opacity: 0.2 }],
    { duration: 700, easing: 'cubic-bezier(.5,-0.2,.6,1)' }
  );
  anim.onfinish = () => {
    ghost.remove();
    cartLink.classList.remove('wiggle');
    void cartLink.offsetWidth;
    cartLink.classList.add('wiggle');
  };
}

function initEffects() {
  // Scroll progress bar + back-to-top button
  const bar = document.createElement('div');
  bar.id = 'scroll-progress';
  document.body.appendChild(bar);
  const top = document.createElement('button');
  top.id = 'to-top';
  top.type = 'button';
  top.setAttribute('aria-label', 'Back to top');
  top.innerHTML = '&uarr;';
  top.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));
  document.body.appendChild(top);
  const onScroll = () => {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    bar.style.transform = 'scaleX(' + (max > 0 ? Math.min(window.scrollY / max, 1) : 0) + ')';
    top.classList.toggle('show', window.scrollY > 500);
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  if (REDUCED_MOTION) return;

  // Button ripple
  document.addEventListener('pointerdown', (e) => {
    const btn = e.target.closest && e.target.closest('.btn:not(:disabled)');
    if (!btn) return;
    const r = btn.getBoundingClientRect();
    const size = Math.max(r.width, r.height) * 2;
    const dot = document.createElement('span');
    dot.className = 'ripple';
    dot.style.cssText = 'width:' + size + 'px;height:' + size + 'px;left:' + (e.clientX - r.left - size / 2) + 'px;top:' + (e.clientY - r.top - size / 2) + 'px';
    btn.appendChild(dot);
    setTimeout(() => dot.remove(), 650);
  });

  // 3D tilt on product cards (mouse only)
  if (window.matchMedia('(hover: hover)').matches) {
    document.addEventListener('mousemove', (e) => {
      const card = e.target.closest && e.target.closest('.grid > article.card');
      if (!card) return;
      const r = card.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5;
      const y = (e.clientY - r.top) / r.height - 0.5;
      card.style.setProperty('--ry', (x * 7).toFixed(2) + 'deg');
      card.style.setProperty('--rx', (-y * 7).toFixed(2) + 'deg');
    });
    document.addEventListener('mouseout', (e) => {
      const card = e.target.closest && e.target.closest('.grid > article.card');
      if (card && !card.contains(e.relatedTarget)) {
        card.style.removeProperty('--rx');
        card.style.removeProperty('--ry');
      }
    });
  }

  // Scroll reveal for sections that are below the fold
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => { if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); } });
    }, { threshold: 0.12 });
    document.querySelectorAll('.related, footer').forEach((el) => { el.classList.add('reveal'); io.observe(el); });
  }

  // Typing animation in the search placeholder
  const search = document.getElementById('search');
  if (search) {
    const words = ['headphones', 'sneakers', 'coffee mugs', 'books', 'yoga mats', 'desk lamps'];
    let w = 0, c = 0, del = false;
    (function tick() {
      if (document.activeElement !== search && !search.value) {
        const word = words[w];
        c += del ? -1 : 1;
        search.placeholder = 'Search ' + word.slice(0, c) + (c % 2 ? '|' : ' ');
        if (!del && c === word.length) { del = true; return setTimeout(tick, 1300); }
        if (del && c === 0) { del = false; w = (w + 1) % words.length; }
      } else {
        search.placeholder = 'Search products...';
      }
      setTimeout(tick, del ? 45 : 90);
    })();
  }

  // Soft fade-out when moving to another page of the shop
  document.addEventListener('click', (e) => {
    const a = e.target.closest && e.target.closest('a[href]');
    if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || a.target) return;
    const href = a.getAttribute('href');
    if (!/^[A-Za-z0-9_-]+\.html(\?|$)/.test(href)) return;
    e.preventDefault();
    document.body.classList.add('leaving');
    setTimeout(() => { window.location.href = href; }, 180);
  });
  window.addEventListener('pageshow', () => document.body.classList.remove('leaving'));
}

function initPage() {
  renderNavbar();
  initEffects();
  // Navbar gets a soft shadow once the page is scrolled
  const nav = document.getElementById('navbar');
  if (nav) {
    const onScroll = () => nav.classList.toggle('scrolled', window.scrollY > 4);
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }
  const year = document.getElementById('year');
  if (year) year.textContent = new Date().getFullYear();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initPage);
} else {
  initPage();
}
