/* Checkout: shipping details -> POST /api/orders */
(() => {
  if (!requireLogin()) return;

  const root = document.getElementById('checkout-root');
  const cart = getCart();

  if (!cart.length) {
    root.innerHTML =
      '<div class="state"><h2>Your cart is empty</h2><p>Add some products before checking out.</p>' +
      '<a class="btn btn-primary" href="index.html">Start shopping</a></div>';
    return;
  }

  const user = getUser() || {};
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem('lastAddress')) || {}; } catch (err) { saved = {}; }

  const total = cart.reduce((s, i) => s + i.price * i.quantity, 0);
  // Profile details (set on the Profile page) come first, then the address from the last order
  const pa = user.address || {};
  const prof = { fullName: user.name, phone: user.phone, city: pa.city, address: pa.street, postalCode: pa.postalCode };
  const val = (key) => esc(prof[key] || saved[key] || '');

  root.innerHTML = `
    <form id="checkout-form" class="cart-layout" novalidate>
      <div class="panel">
        <h2>Shipping details</h2>
        <div id="form-alert" class="alert error" role="alert" hidden></div>
        <div class="form-grid">
          <div class="field full">
            <label for="fullName">Full name</label>
            <input id="fullName" name="fullName" autocomplete="name" value="${val('fullName', user.name)}">
          </div>
          <div class="field">
            <label for="phone">Phone number</label>
            <input id="phone" name="phone" type="tel" autocomplete="tel" placeholder="03XX XXXXXXX" value="${val('phone')}">
          </div>
          <div class="field">
            <label for="city">City</label>
            <input id="city" name="city" autocomplete="address-level2" value="${val('city')}">
          </div>
          <div class="field full">
            <label for="address">Street address</label>
            <input id="address" name="address" autocomplete="street-address" placeholder="House, street, area" value="${val('address')}">
          </div>
          <div class="field">
            <label for="postalCode">Postal code (optional)</label>
            <input id="postalCode" name="postalCode" autocomplete="postal-code" value="${val('postalCode')}">
          </div>
        </div>

        <h2>Payment</h2>
        <div class="radio-card">
          <input type="radio" checked disabled aria-label="Cash on Delivery">
          <div><strong>Cash on Delivery</strong><span>Pay when your order arrives.</span></div>
        </div>
      </div>

      <aside class="summary">
        <h2>Your order</h2>
        <div class="sum-items">
          ${cart.map((i) =>
            `<div class="sum-item"><span>${esc(i.name)} &times; ${i.quantity}</span><span>${money(i.price * i.quantity)}</span></div>`
          ).join('')}
        </div>
        <div class="sum-row"><span>Shipping</span><span>Free</span></div>
        <div class="sum-row total"><span>Total</span><span>${money(total)}</span></div>
        <button type="submit" id="place-order" class="btn btn-primary btn-lg">Place order</button>
        <a href="cart.html" class="btn btn-ghost">Back to cart</a>
      </aside>
    </form>`;

  const form = document.getElementById('checkout-form');
  const alertBox = document.getElementById('form-alert');
  const submitBtn = document.getElementById('place-order');

  function showAlert(html) {
    alertBox.innerHTML = html;
    alertBox.hidden = false;
    alertBox.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  function validate(a) {
    if (a.fullName.length < 2) return ['fullName', 'Please enter your full name.'];
    if (!/^[0-9+\-\s()]{7,20}$/.test(a.phone)) return ['phone', 'Please enter a valid phone number.'];
    if (a.city.length < 2) return ['city', 'Please enter your city.'];
    if (a.address.length < 5) return ['address', 'Please enter your full street address.'];
    return null;
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    alertBox.hidden = true;

    const get = (id) => document.getElementById(id).value.trim();
    const address = {
      fullName: get('fullName'),
      phone: get('phone'),
      city: get('city'),
      address: get('address'),
      postalCode: get('postalCode'),
    };

    const problem = validate(address);
    if (problem) {
      showAlert(esc(problem[1]));
      document.getElementById(problem[0]).focus();
      return;
    }

    submitBtn.disabled = true;
    submitBtn.textContent = 'Placing order...';

    try {
      const data = await api('/orders', {
        method: 'POST',
        body: JSON.stringify({
          items: cart.map((i) => ({ productId: i.productId, quantity: i.quantity })),
          shippingAddress: address,
          paymentMethod: 'Cash on Delivery',
        }),
      });

      saveCart([]);
      localStorage.setItem('lastAddress', JSON.stringify(address));
      window.location.href = 'order.html?id=' + encodeURIComponent(data.order._id) + '&placed=1';
    } catch (err) {
      const stockProblem = /stock|no longer exist/i.test(err.message);
      showAlert(esc(err.message) + (stockProblem ? ' <a href="cart.html">Review your cart</a>' : ''));
      submitBtn.disabled = false;
      submitBtn.textContent = 'Place order';
    }
  });
})();
