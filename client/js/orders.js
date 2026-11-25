/* Order history for the logged-in user */
(async () => {
  if (!requireLogin()) return;
  const root = document.getElementById('orders-root');

  try {
    const { orders } = await api('/orders/my');

    if (!orders.length) {
      root.innerHTML =
        '<div class="state"><h2>No orders yet</h2><p>When you place an order it will show up here.</p>' +
        '<a class="btn btn-primary" href="index.html">Start shopping</a></div>';
      return;
    }

    root.innerHTML = '<div class="order-list">' + orders.map((o) => {
      const count = o.items.reduce((s, i) => s + i.quantity, 0);
      const thumbs = o.items.slice(0, 4).map((i) =>
        '<img class="thumb" src="' + esc(i.image || window.PLACEHOLDER) + '" alt="' + esc(i.name) +
        '" onerror="this.onerror=null;this.src=window.PLACEHOLDER">'
      ).join('');
      return (
        '<article class="order-card">' +
          '<div>' +
            '<h3>Order #' + shortId(o._id) + '</h3>' +
            '<div class="order-meta">' + esc(formatDate(o.createdAt)) + ' &middot; ' + count + ' item' + (count === 1 ? '' : 's') + '</div>' +
            '<div class="order-thumbs">' + thumbs + '</div>' +
          '</div>' +
          '<div class="order-right">' +
            statusBadge(o.status) +
            '<strong class="price">' + money(o.totalPrice) + '</strong>' +
            '<a class="btn btn-ghost btn-sm" href="order.html?id=' + encodeURIComponent(o._id) + '">View details</a>' +
          '</div>' +
        '</article>'
      );
    }).join('') + '</div>';
  } catch (err) {
    root.innerHTML = '<div class="state error"><h2>Could not load your orders</h2><p>' + esc(err.message) + '</p></div>';
  }
})();
