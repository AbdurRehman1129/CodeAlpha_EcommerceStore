/* Product details page */
(async () => {
  const root = document.getElementById('product');
  const relatedSection = document.getElementById('related-section');
  const relatedEl = document.getElementById('related');
  const id = new URLSearchParams(window.location.search).get('id');

  function showError(message) {
    document.getElementById('crumb-cat').textContent = '-';
    document.getElementById('crumb-name').textContent = 'Not found';
    root.className = '';
    root.innerHTML =
      '<div class="state error"><h2>Product not found</h2><p>' + esc(message) + '</p>' +
      '<a class="btn btn-primary" href="index.html">Back to shop</a></div>';
  }

  function render(product) {
    document.title = product.name + ' - CodeShop';
    document.getElementById('crumb-cat').innerHTML =
      '<a href="index.html?category=' + encodeURIComponent(product.category) + '">' + esc(product.category) + '</a>';
    document.getElementById('crumb-name').textContent = product.name;

    const out = product.stock <= 0;
    const maxQty = Math.max(1, Math.min(product.stock, 10));
    const stockText = out
      ? 'Out of stock'
      : product.stock <= 5 ? 'Only ' + product.stock + ' left in stock' : 'In stock';

    root.innerHTML =
      '<div class="detail-img"><img src="' + esc(product.image || window.PLACEHOLDER) + '" alt="' + esc(product.name) +
      '" onerror="this.onerror=null;this.src=window.PLACEHOLDER"></div>' +
      '<div class="detail-info">' +
        '<span class="card-cat">' + esc(product.category) + '</span>' +
        '<h1>' + esc(product.name) + '</h1>' +
        '<div class="price price-lg">' + money(product.price) + '</div>' +
        '<p class="stock ' + (out ? 'out' : 'in') + '">' + stockText + '</p>' +
        '<p class="desc">' + esc(product.description || 'No description available.') + '</p>' +
        (out
          ? ''
          : '<div class="qty-row">' +
              '<div class="qty">' +
                '<button id="minus" class="qty-btn" aria-label="Decrease quantity">&minus;</button>' +
                '<input id="qty" type="number" value="1" min="1" max="' + maxQty + '" aria-label="Quantity">' +
                '<button id="plus" class="qty-btn" aria-label="Increase quantity">+</button>' +
              '</div>' +
              '<button id="add" class="btn btn-primary btn-lg">Add to cart</button>' +
            '</div>') +
        '<a href="index.html" class="back">&larr; Continue shopping</a>' +
      '</div>';

    if (out) return;

    const qtyInput = document.getElementById('qty');
    const clamp = () => {
      let v = parseInt(qtyInput.value, 10);
      if (isNaN(v) || v < 1) v = 1;
      if (v > maxQty) v = maxQty;
      qtyInput.value = v;
      return v;
    };
    const bump = () => { qtyInput.classList.remove('bump'); void qtyInput.offsetWidth; qtyInput.classList.add('bump'); };
    document.getElementById('minus').addEventListener('click', () => { qtyInput.value = clamp() - 1; clamp(); bump(); });
    document.getElementById('plus').addEventListener('click', () => { qtyInput.value = clamp() + 1; clamp(); bump(); });
    qtyInput.addEventListener('change', clamp);
    document.getElementById('add').addEventListener('click', (e) => { if (addToCart(product, clamp())) { flashAdded(e.currentTarget); flyToCart(e.currentTarget); } });
  }

  async function loadRelated(product) {
    try {
      const data = await api('/products?category=' + encodeURIComponent(product.category) + '&limit=5');
      const items = data.products.filter((p) => p._id !== product._id).slice(0, 4);
      if (!items.length) return;
      const byId = new Map(items.map((p) => [p._id, p]));
      relatedEl.innerHTML = items.map(productCardHTML).join('');
      bindAddToCart(relatedEl, (pid) => byId.get(pid));
      relatedSection.hidden = false;
    } catch (err) {
      /* related products are optional - ignore errors */
    }
  }

  if (!id) {
    showError('No product was selected.');
    return;
  }

  try {
    const data = await api('/products/' + encodeURIComponent(id));
    root.className = 'detail';
    render(data.product);
    loadRelated(data.product);
  } catch (err) {
    showError(err.message);
  }
})();
