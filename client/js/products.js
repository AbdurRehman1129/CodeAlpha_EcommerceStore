/* Home page: search, category filter, sort, price range, pagination */
(() => {
  const LIMIT = 8;

  const grid = document.getElementById('grid');
  const pills = document.getElementById('category-pills');
  const info = document.getElementById('result-info');
  const pagination = document.getElementById('pagination');
  const searchInput = document.getElementById('search');
  const sortSelect = document.getElementById('sort');
  const minInput = document.getElementById('minPrice');
  const maxInput = document.getElementById('maxPrice');
  const clearBtn = document.getElementById('clear');

  const productsById = new Map();
  const state = { search: '', category: '', sort: 'newest', minPrice: '', maxPrice: '', page: 1 };
  let requestId = 0;

  /* ----- keep filters in the URL so refresh / sharing keeps them ----- */
  function readURL() {
    const p = new URLSearchParams(window.location.search);
    state.search = p.get('search') || '';
    state.category = p.get('category') || '';
    state.sort = p.get('sort') || 'newest';
    state.minPrice = p.get('minPrice') || '';
    state.maxPrice = p.get('maxPrice') || '';
    state.page = Math.max(parseInt(p.get('page'), 10) || 1, 1);
  }

  function syncURL() {
    const p = new URLSearchParams();
    if (state.search) p.set('search', state.search);
    if (state.category) p.set('category', state.category);
    if (state.sort !== 'newest') p.set('sort', state.sort);
    if (state.minPrice) p.set('minPrice', state.minPrice);
    if (state.maxPrice) p.set('maxPrice', state.maxPrice);
    if (state.page > 1) p.set('page', state.page);
    const qs = p.toString();
    history.replaceState(null, '', qs ? '?' + qs : window.location.pathname);
  }

  function syncControls() {
    searchInput.value = state.search;
    sortSelect.value = state.sort;
    minInput.value = state.minPrice;
    maxInput.value = state.maxPrice;
  }

  /* ----- categories ----- */
  function renderPills(categories) {
    const all = [''].concat(categories);
    pills.innerHTML = all
      .map((c) =>
        '<button class="pill' + (state.category === c ? ' active' : '') + '" data-cat="' + esc(c) + '">' +
        (c === '' ? 'All' : esc(c)) + '</button>'
      )
      .join('');
  }

  async function loadCategories() {
    try {
      const data = await api('/products/categories');
      renderPills(data.categories);
    } catch (err) {
      pills.innerHTML = '';
    }
  }

  /* ----- products ----- */
  function showSkeleton() {
    grid.innerHTML = new Array(LIMIT + 1).join('<div class="card skeleton"></div>');
  }

  function renderPagination(page, pages) {
    if (pages <= 1) {
      pagination.innerHTML = '';
      return;
    }
    pagination.innerHTML =
      '<button class="btn btn-ghost btn-sm" data-page="' + (page - 1) + '"' + (page <= 1 ? ' disabled' : '') + '>&larr; Prev</button>' +
      '<span class="muted">Page ' + page + ' of ' + pages + '</span>' +
      '<button class="btn btn-ghost btn-sm" data-page="' + (page + 1) + '"' + (page >= pages ? ' disabled' : '') + '>Next &rarr;</button>';
  }

  async function loadProducts() {
    const myRequest = ++requestId;
    showSkeleton();

    const q = new URLSearchParams({ limit: LIMIT, page: state.page, sort: state.sort });
    if (state.search) q.set('search', state.search);
    if (state.category) q.set('category', state.category);
    if (state.minPrice) q.set('minPrice', state.minPrice);
    if (state.maxPrice) q.set('maxPrice', state.maxPrice);

    try {
      const data = await api('/products?' + q.toString());
      if (myRequest !== requestId) return; // a newer request replaced this one

      // e.g. URL says page 5 but only 2 pages exist
      if (!data.products.length && data.total > 0 && state.page > 1) {
        state.page = 1;
        return loadProducts();
      }

      productsById.clear();
      data.products.forEach((p) => productsById.set(p._id, p));

      if (!data.products.length) {
        grid.innerHTML =
          '<div class="state"><h2>No products found</h2><p>Try a different search or clear the filters.</p>' +
          '<button class="btn btn-primary" id="empty-clear">Clear filters</button></div>';
      } else {
        grid.innerHTML = data.products.map(productCardHTML).join('');
      }

      info.textContent = data.total + ' product' + (data.total === 1 ? '' : 's') + ' found';
      renderPagination(data.page, data.pages);
    } catch (err) {
      if (myRequest !== requestId) return;
      grid.innerHTML = '<div class="state error"><h2>Something went wrong</h2><p>' + esc(err.message) + '</p></div>';
      info.textContent = '';
      pagination.innerHTML = '';
    }
    syncURL();
  }

  function resetAndLoad() {
    state.page = 1;
    loadProducts();
  }

  function clearFilters() {
    state.search = '';
    state.category = '';
    state.sort = 'newest';
    state.minPrice = '';
    state.maxPrice = '';
    state.page = 1;
    syncControls();
    renderActivePill();
    loadProducts();
  }

  function renderActivePill() {
    pills.querySelectorAll('.pill').forEach((b) => {
      b.classList.toggle('active', b.dataset.cat === state.category);
    });
  }

  /* ----- events ----- */
  searchInput.addEventListener('input', debounce(() => {
    state.search = searchInput.value.trim();
    resetAndLoad();
  }, 350));

  sortSelect.addEventListener('change', () => {
    state.sort = sortSelect.value;
    resetAndLoad();
  });

  const onPrice = debounce(() => {
    state.minPrice = minInput.value;
    state.maxPrice = maxInput.value;
    resetAndLoad();
  }, 450);
  minInput.addEventListener('input', onPrice);
  maxInput.addEventListener('input', onPrice);

  pills.addEventListener('click', (e) => {
    const btn = e.target.closest('.pill');
    if (!btn) return;
    state.category = btn.dataset.cat;
    renderActivePill();
    resetAndLoad();
  });

  clearBtn.addEventListener('click', clearFilters);

  grid.addEventListener('click', (e) => {
    if (e.target.id === 'empty-clear') clearFilters();
  });
  bindAddToCart(grid, (id) => productsById.get(id));

  pagination.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-page]');
    if (!btn || btn.disabled) return;
    state.page = Number(btn.dataset.page);
    loadProducts();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  /* ----- start ----- */
  readURL();
  syncControls();
  loadCategories();
  loadProducts();
})();
