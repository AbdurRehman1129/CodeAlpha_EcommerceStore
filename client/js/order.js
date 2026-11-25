/* Single order page (also the "thank you" page after checkout) */
(async () => {
  if (!requireLogin()) return;

  const root = document.getElementById('order-root');
  const params = new URLSearchParams(window.location.search);
  const id = params.get('id');
  const justPlaced = params.get('placed') === '1';
  const FLOW = ['Pending', 'Processing', 'Shipped', 'Delivered'];

  function showError(message) {
    root.innerHTML =
      '<div class="state error"><h2>Order not found</h2><p>' + esc(message) + '</p>' +
      '<a class="btn btn-primary" href="orders.html">Back to my orders</a></div>';
  }

  if (!id) return showError('No order was selected.');

  try {
    const { order: o } = await api('/orders/' + encodeURIComponent(id));
    document.title = 'Order #' + shortId(o._id) + ' - CodeShop';

    const reached = FLOW.indexOf(o.status);
    const steps = o.status === 'Cancelled'
      ? ''
      : '<div class="steps">' + FLOW.map((s, i) =>
          '<div class="step' + (i <= reached ? ' done' : '') + '">' + s + '</div>').join('') + '</div>';

    const a = o.shippingAddress;
    root.innerHTML =
      (justPlaced
        ? '<div class="alert success success-banner"><svg class="check" viewBox="0 0 52 52" aria-hidden="true"><circle class="check-circle" cx="26" cy="26" r="24"/><path class="check-mark" d="M14 27l8 8 16-17"/></svg>' +
          '<div><strong>Thank you!</strong> Your order has been placed. We&rsquo;ll get it ready for you.</div></div>'
        : '') +
      '<div class="panel">' +
        '<div class="order-head"><h1>Order #' + shortId(o._id) + '</h1>' + statusBadge(o.status) + '</div>' +
        '<p class="order-meta">Placed on ' + esc(formatDate(o.createdAt)) + '</p>' +
        steps +
        '<h2 style="margin-top:22px">Items</h2>' +
        o.items.map((i) =>
          '<div class="line-item">' +
            '<img src="' + esc(i.image || window.PLACEHOLDER) + '" alt="' + esc(i.name) + '" onerror="this.onerror=null;this.src=window.PLACEHOLDER">' +
            '<div><a class="ci-name" href="product.html?id=' + esc(i.product) + '">' + esc(i.name) + '</a>' +
              '<div class="ci-unit">' + money(i.price) + ' &times; ' + i.quantity + '</div></div>' +
            '<div class="ci-total">' + money(i.price * i.quantity) + '</div>' +
          '</div>'
        ).join('') +
        '<div class="sum-row total" style="border-top:1px solid var(--border);margin-top:8px;padding-top:14px"><span>Total</span><span>' + money(o.totalPrice) + '</span></div>' +
        '<div class="info-grid">' +
          '<div><h2>Shipping to</h2><p>' + esc(a.fullName) + '<br>' + esc(a.address) + '<br>' + esc(a.city) +
            (a.postalCode ? ' ' + esc(a.postalCode) : '') + '<br>' + esc(a.phone) + '</p></div>' +
          '<div><h2>Payment</h2><p>' + esc(o.paymentMethod) + '</p></div>' +
        '</div>' +
      '</div>' +
      '<p style="margin-top:18px"><a class="back" href="orders.html">&larr; All my orders</a></p>';
  } catch (err) {
    showError(err.message);
  }
})();
