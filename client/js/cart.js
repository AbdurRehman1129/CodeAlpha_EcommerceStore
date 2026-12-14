/* Cart page: view, change quantity, remove, totals, checkout button */
(() => {
  const root = document.getElementById('cart-root');
  let notices = [];
  let firstRender = true;

  function totals(cart) {
    return {
      items: cart.reduce((s, i) => s + i.quantity, 0),
      subtotal: cart.reduce((s, i) => s + i.price * i.quantity, 0),
    };
  }

  function noticesHTML() {
    return notices.map((n) => `<div class="alert info">${esc(n)}</div>`).join('');
  }

  function itemHTML(i) {
    const max = Math.min(i.stock, 99);
    return `
      <article class="cart-item" data-id="${esc(i.productId)}">
        <a href="product.html?id=${esc(i.productId)}">
          <img src="${esc(i.image || window.PLACEHOLDER)}" alt="${esc(i.name)}" onerror="this.onerror=null;this.src=window.PLACEHOLDER">
        </a>
        <div>
          <a class="ci-name" href="product.html?id=${esc(i.productId)}">${esc(i.name)}</a>
          <div class="ci-unit">${money(i.price)} each</div>
          <div class="ci-controls">
            <div class="qty">
              <button class="qty-btn" data-minus aria-label="Decrease quantity">&minus;</button>
              <input class="ci-qty" type="number" min="1" max="${max}" value="${i.quantity}" aria-label="Quantity">
              <button class="qty-btn" data-plus aria-label="Increase quantity">+</button>
            </div>
            <button class="link-btn" data-remove>Remove</button>
          </div>
        </div>
        <div class="ci-total">${money(i.price * i.quantity)}</div>
      </article>`;
  }

  function render() {
    const cart = getCart();
    updateCartBadge();
    // entrance animation only on the first paint, not on every quantity click
    root.classList.toggle('enter', firstRender);
    firstRender = false;

    if (!cart.length) {
      root.innerHTML = noticesHTML() +
        `<div class="state"><h2>Your cart is empty</h2>
         <p>Looks like you haven't added anything yet.</p>
         <a class="btn btn-primary" href="index.html">Start shopping</a></div>`;
      return;
    }

    const { items, subtotal } = totals(cart);
    root.innerHTML = noticesHTML() + `
      <div class="cart-layout">
        <div class="cart-list">${cart.map(itemHTML).join('')}</div>
        <aside class="summary">
          <h2>Order summary</h2>
          <div class="sum-row"><span>Items (${items})</span><span>${money(subtotal)}</span></div>
          <div class="sum-row"><span>Shipping</span><span>Free</span></div>
          <div class="sum-row total"><span>Total</span><span>${money(subtotal)}</span></div>
          <button id="checkout" class="btn btn-primary btn-lg">Proceed to checkout</button>
          <a href="index.html" class="btn btn-ghost">Continue shopping</a>
          <button id="clear-cart" class="link-btn">Clear cart</button>
        </aside>
      </div>`;
  }

  /* ----- cart changes ----- */
  function setQuantity(id, wanted) {
    const cart = getCart();
    const item = cart.find((i) => i.productId === id);
    if (!item) return;

    const max = Math.min(item.stock, 99);
    if (isNaN(wanted) || wanted < 1) wanted = 1;
    if (wanted > max) {
      toast('Only ' + item.stock + ' in stock', 'error');
      wanted = max;
    }
    item.quantity = wanted;
    saveCart(cart);
    render();
  }

  function removeItem(id) {
    const row = root.querySelector('.cart-item[data-id="' + id + '"]');
    const done = () => { saveCart(getCart().filter((i) => i.productId !== id)); render(); };
    if (!row || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return done();
    row.classList.add('removing');
    setTimeout(done, 260);
  }

  root.addEventListener('click', async (e) => {
    const row = e.target.closest('.cart-item');
    if (row) {
      const id = row.dataset.id;
      const item = getCart().find((i) => i.productId === id);
      if (e.target.closest('[data-minus]') && item) setQuantity(id, item.quantity - 1);
      else if (e.target.closest('[data-plus]') && item) setQuantity(id, item.quantity + 1);
      else if (e.target.closest('[data-remove]')) removeItem(id);
      return;
    }

    if (e.target.id === 'clear-cart') {
      if (await confirmDialog('All items will be removed from your cart.', { title: 'Clear your cart?', confirmText: 'Clear cart', danger: true })) {
        saveCart([]);
        notices = [];
        render();
      }
    }

    if (e.target.id === 'checkout') {
      // Guests are sent to log in first, then straight back to checkout
      window.location.href = localStorage.getItem('token')
        ? 'checkout.html'
        : 'login.html?next=checkout.html';
    }
  });

  root.addEventListener('change', (e) => {
    if (!e.target.classList.contains('ci-qty')) return;
    const row = e.target.closest('.cart-item');
    setQuantity(row.dataset.id, parseInt(e.target.value, 10));
  });

  /* ----- re-check prices and stock with the server ----- */
  async function refreshFromServer() {
    const cart = getCart();
    if (!cart.length) return;

    const results = await Promise.all(
      cart.map((item) =>
        api('/products/' + encodeURIComponent(item.productId))
          .then((d) => ({ item, product: d.product }))
          .catch((error) => ({ item, error }))
      )
    );

    const next = [];
    const found = [];
    for (const r of results) {
      if (r.error) {
        // product deleted -> drop it; network trouble -> keep what we have
        if (/not found/i.test(r.error.message)) {
          found.push('"' + r.item.name + '" is no longer available and was removed.');
        } else {
          next.push(r.item);
        }
        continue;
      }
      const p = r.product;
      if (p.stock <= 0) {
        found.push('"' + p.name + '" is out of stock and was removed.');
        continue;
      }
      let qty = r.item.quantity;
      if (qty > p.stock) {
        qty = p.stock;
        found.push('Quantity of "' + p.name + '" was reduced to ' + p.stock + ' (limited stock).');
      }
      if (p.price !== r.item.price) {
        found.push('The price of "' + p.name + '" changed to ' + money(p.price) + '.');
      }
      next.push({ ...r.item, name: p.name, price: p.price, image: p.image, stock: p.stock, quantity: qty });
    }

    saveCart(next);
    if (found.length) notices = found;
    render();
  }

  render();
  refreshFromServer();
})();
