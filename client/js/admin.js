/* Admin dashboard. What each person sees depends on their role's permissions
   (Products, Orders, Customers, Staff, Roles). The real protection is on the server:
   every admin route checks the user's permissions. */
(() => {
  if (!requireLogin()) return;

  const root = document.getElementById('admin-root');
  let user = getUser();

  const blocked = (title, msg) => {
    root.innerHTML =
      '<div class="state error"><h2>' + title + '</h2><p>' + msg + '</p>' +
      '<a class="btn btn-primary" href="index.html">Back to shop</a></div>';
  };

  if (!user || user.role !== 'admin') {
    blocked('Admins only', 'You need a staff account to view this page.');
    return;
  }

  const STATUSES = ['Pending', 'Processing', 'Shipped', 'Delivered', 'Cancelled'];
  let can = (perm) => !!(user.permissions && user.permissions.includes(perm));
  let products = [];

  // Panels are created up front and only added to the page if the user may see them
  const productsEl = document.createElement('div');
  const ordersEl = document.createElement('div');

  /* ---------------- products ---------------- */
  async function fetchAllProducts() {
    let all = [];
    let page = 1;
    let pages = 1;
    do {
      const d = await api('/products?limit=50&sort=name&page=' + page);
      all = all.concat(d.products);
      pages = d.pages;
      page++;
    } while (page <= pages);
    return all;
  }

  function renderProducts() {
    const rows = products.map((p) =>
      '<tr data-id="' + esc(p._id) + '">' +
        '<td><img class="thumb" src="' + esc(p.image || window.PLACEHOLDER) + '" alt="" onerror="this.onerror=null;this.src=window.PLACEHOLDER"></td>' +
        '<td>' + esc(p.name) + '</td>' +
        '<td>' + esc(p.category) + '</td>' +
        '<td>' + money(p.price) + '</td>' +
        '<td>' + esc(p.stock) + '</td>' +
        '<td><div class="actions">' +
          (can('products.edit') ? '<button class="btn btn-ghost btn-sm" data-edit>Edit</button>' : '') +
          (can('products.delete') ? '<button class="btn btn-danger btn-sm" data-delete>Delete</button>' : '') +
        '</div></td>' +
      '</tr>'
    ).join('');

    productsEl.innerHTML =
      '<div class="admin-bar"><h2>Products (' + products.length + ')</h2>' +
      (can('products.create') ? '<button class="btn btn-primary btn-sm" id="add-product">+ Add product</button>' : '') + '</div>' +
      '<div id="product-form-box" hidden></div>' +
      '<div class="table-wrap"><table><thead><tr><th></th><th>Name</th><th>Category</th><th>Price</th><th>Stock</th><th></th></tr></thead>' +
      '<tbody>' + (rows || '<tr><td colspan="6">No products yet.</td></tr>') + '</tbody></table></div>';
  }

  function openForm(product) {
    const p = product || { name: '', category: '', price: '', stock: '', image: '', description: '' };
    const box = document.getElementById('product-form-box');
    box.innerHTML =
      '<form id="product-form" class="panel" novalidate data-id="' + esc(product ? product._id : '') + '">' +
        '<h2>' + (product ? 'Edit product' : 'Add product') + '</h2>' +
        '<div id="pf-alert" class="alert error" hidden></div>' +
        '<div class="form-grid">' +
          '<div class="field full"><label for="pf-name">Name</label><input id="pf-name" value="' + esc(p.name) + '"></div>' +
          '<div class="field"><label for="pf-category">Category</label><input id="pf-category" value="' + esc(p.category) + '" placeholder="e.g. Electronics"></div>' +
          '<div class="field"><label for="pf-price">Price ($)</label><input id="pf-price" type="number" min="0" step="0.01" value="' + esc(p.price) + '"></div>' +
          '<div class="field"><label for="pf-stock">Stock</label><input id="pf-stock" type="number" min="0" step="1" value="' + esc(p.stock) + '"></div>' +
          '<div class="field"><label for="pf-image">Image URL</label><input id="pf-image" value="' + esc(p.image) + '" placeholder="https://..."></div>' +
          '<div class="field full"><label for="pf-desc">Description</label><textarea id="pf-desc">' + esc(p.description) + '</textarea></div>' +
        '</div>' +
        '<div style="display:flex;gap:10px"><button type="submit" class="btn btn-primary">Save product</button>' +
        '<button type="button" class="btn btn-ghost" id="pf-cancel">Cancel</button></div>' +
      '</form>';
    box.hidden = false;
    box.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  productsEl.addEventListener('click', async (e) => {
    if (e.target.id === 'add-product') return openForm(null);
    if (e.target.id === 'pf-cancel') { document.getElementById('product-form-box').hidden = true; return; }

    const row = e.target.closest('tr[data-id]');
    if (!row) return;
    const product = products.find((p) => p._id === row.dataset.id);
    if (!product) return;

    if (e.target.closest('[data-edit]')) return openForm(product);

    if (e.target.closest('[data-delete]')) {
      if (!(await confirmDialog('"' + product.name + '" will be removed from the store. This cannot be undone.', { title: 'Delete product?', confirmText: 'Delete', danger: true }))) return;
      try {
        await api('/products/' + encodeURIComponent(product._id), { method: 'DELETE' });
        toast('Product deleted');
        products = await fetchAllProducts();
        renderProducts();
      } catch (err) {
        toast(err.message, 'error');
      }
    }
  });

  productsEl.addEventListener('submit', async (e) => {
    if (e.target.id !== 'product-form') return;
    e.preventDefault();

    const form = e.target;
    const alertBox = document.getElementById('pf-alert');
    const data = {
      name: document.getElementById('pf-name').value.trim(),
      category: document.getElementById('pf-category').value.trim(),
      price: document.getElementById('pf-price').value,
      stock: document.getElementById('pf-stock').value,
      image: document.getElementById('pf-image').value.trim(),
      description: document.getElementById('pf-desc').value.trim(),
    };

    const fail = (msg) => { alertBox.textContent = msg; alertBox.hidden = false; };
    if (!data.name) return fail('Name is required.');
    if (!data.category) return fail('Category is required.');
    if (data.price === '' || isNaN(data.price) || Number(data.price) < 0) return fail('Enter a valid price (0 or more).');
    if (data.stock === '' || !Number.isInteger(Number(data.stock)) || Number(data.stock) < 0) return fail('Stock must be a whole number (0 or more).');
    data.price = Number(data.price);
    data.stock = Number(data.stock);

    const id = form.dataset.id;
    try {
      await api(id ? '/products/' + encodeURIComponent(id) : '/products', {
        method: id ? 'PUT' : 'POST',
        body: JSON.stringify(data),
      });
      toast(id ? 'Product updated' : 'Product added');
      products = await fetchAllProducts();
      renderProducts();
    } catch (err) {
      fail(err.message);
    }
  });

  /* ---------------- orders ---------------- */
  async function loadOrders() {
    ordersEl.innerHTML = '<div class="card skeleton"></div>';
    try {
      const { orders } = await api('/orders');
      const rows = orders.map((o) =>
        '<tr data-id="' + esc(o._id) + '">' +
          '<td>#' + shortId(o._id) + '</td>' +
          '<td>' + esc(o.user ? o.user.name : 'Deleted user') + '<br><span class="muted">' + esc(o.user ? o.user.email : '') + '</span></td>' +
          '<td>' + esc(formatDate(o.createdAt)) + '</td>' +
          '<td>' + money(o.totalPrice) + '</td>' +
          '<td><select class="status-select" aria-label="Order status"' + (can('orders.update') ? '' : ' disabled') + '>' +
            STATUSES.map((s) => '<option' + (s === o.status ? ' selected' : '') + '>' + s + '</option>').join('') +
          '</select></td>' +
          '<td><a class="btn btn-ghost btn-sm" href="order.html?id=' + encodeURIComponent(o._id) + '">View</a></td>' +
        '</tr>'
      ).join('');

      ordersEl.innerHTML =
        '<div class="admin-bar"><h2>Orders (' + orders.length + ')</h2></div>' +
        '<div class="table-wrap"><table><thead><tr><th>Order</th><th>Customer</th><th>Date</th><th>Total</th><th>Status</th><th></th></tr></thead>' +
        '<tbody>' + (rows || '<tr><td colspan="6">No orders yet.</td></tr>') + '</tbody></table></div>';
    } catch (err) {
      ordersEl.innerHTML = '<div class="state error"><h2>Could not load orders</h2><p>' + esc(err.message) + '</p></div>';
    }
  }

  ordersEl.addEventListener('change', async (e) => {
    if (!e.target.classList.contains('status-select')) return;
    const row = e.target.closest('tr[data-id]');
    try {
      await api('/orders/' + encodeURIComponent(row.dataset.id) + '/status', {
        method: 'PUT',
        body: JSON.stringify({ status: e.target.value }),
      });
      toast('Order status updated to ' + e.target.value);
    } catch (err) {
      toast(err.message, 'error');
      loadOrders(); // put the dropdown back to the real value
    }
  });

  /* ---------------- tabs ---------------- */
  // Built-in tabs, then Customers / Staff / Roles from admin-team.js
  const ctx = {
    get user() { return user; },
    can: (p) => can(p),
  };

  function buildTabs() {
    return [
      {
        id: 'products', label: 'Products', el: productsEl,
        allowed: () => ['products.view', 'products.create', 'products.edit', 'products.delete'].some(can),
        init: async () => {
          productsEl.innerHTML = '<div class="card skeleton"></div>';
          try { products = await fetchAllProducts(); renderProducts(); }
          catch (err) { productsEl.innerHTML = '<div class="state error"><h2>Could not load products</h2><p>' + esc(err.message) + '</p></div>'; }
        },
      },
      {
        id: 'orders', label: 'Orders', el: ordersEl,
        allowed: () => can('orders.view'),
        init: () => loadOrders(),
      },
      ...(window.AdminTabs || []).map((t) => ({
        id: t.id, label: t.label, el: document.createElement('div'),
        allowed: () => t.allowed(can),
        init: function () { return t.init(this.el, ctx); },
      })),
    ].filter((t) => t.allowed());
  }

  function render() {
    const tabs = buildTabs();
    if (!tabs.length) {
      blocked('No access yet', 'Your role (' + esc((user.staffRole && user.staffRole.name) || 'staff') + ') has no admin permissions. Ask the store owner to update it.');
      return;
    }

    root.innerHTML =
      '<p class="muted role-line">Signed in as <strong>' + esc(user.name) + '</strong> ' +
      '<span class="role-chip' + (user.isSuperAdmin ? ' super' : '') + '">' + esc((user.staffRole && user.staffRole.name) || 'Staff') + '</span></p>' +
      '<div class="tabs" role="tablist">' +
        tabs.map((t, i) => '<button class="pill' + (i === 0 ? ' active' : '') + '" role="tab" data-tab="' + t.id + '">' + esc(t.label) + '</button>').join('') +
      '</div>';

    const loaded = new Set();
    const show = (id) => {
      root.querySelectorAll('[data-tab]').forEach((b) => b.classList.toggle('active', b.dataset.tab === id));
      tabs.forEach((t) => {
        t.el.hidden = t.id !== id;
        if (t.id === id && !loaded.has(id)) { loaded.add(id); t.init(); }
      });
    };

    tabs.forEach((t) => { t.el.hidden = true; root.appendChild(t.el); });
    root.addEventListener('click', (e) => {
      const tab = e.target.closest('[data-tab]');
      if (tab) show(tab.dataset.tab);
    });
    show(tabs[0].id);
  }

  /* ---------------- start ---------------- */
  // Ask the server who we are right now: the role may have changed since login
  root.innerHTML = '<div class="card skeleton"></div>';
  api('/auth/me')
    .then((d) => {
      user = d.user;
      updateStoredUser(user); // also refreshes the navbar (admin link, name)
      if (user.role !== 'admin') return blocked('Admins only', 'Your account no longer has staff access.');
      render();
    })
    .catch((err) => blocked('Could not load the admin panel', esc(err.message)));
})();
