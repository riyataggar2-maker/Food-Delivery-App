// Customer storefront: browse -> cart -> checkout -> pay -> track.
let cart = [], me = null, appliedCoupon = null, trackTimer = null, menuState = {};
const STEPS = ['PLACED', 'CONFIRMED', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED'];
const LABELS = { PLACED: 'Placed', CONFIRMED: 'Confirmed', PREPARING: 'Preparing', OUT_FOR_DELIVERY: 'On the way', DELIVERED: 'Delivered', CANCELLED: 'Cancelled' };
const DELIVERY_FEE = 40;   // display only; the server calculates the real total
const isCustomer = () => !!Auth.token && Auth.user && Auth.user.role === 'CUSTOMER';

document.addEventListener('DOMContentLoaded', async () => {
  renderAuth();
  $('#search').addEventListener('input', debounce(loadRestaurants, 300));
  $('#cartBtn').onclick = openCart;
  $('#navOrders').onclick = () => isCustomer() ? showOrders() : goLogin();
  $('#brand').onclick = e => { e.preventDefault(); $('#search').value = ''; loadRestaurants(); };
  modalCloseHook = () => clearInterval(trackTimer);
  loadRestaurants();
  if (isCustomer()) {
    try { me = await api('/auth/me'); await loadCart(); } catch (e) { /* api() already handles expired sessions */ }
  }
});

function renderAuth() {
  const u = Auth.user;
  let html;
  if (!u || !Auth.token) html = '<a class="btn" href="/login.html">Log in</a>';
  else {
    const panel = u.role === 'ADMIN' ? '<a class="btn ghost" href="/admin.html">Admin panel</a>'
                : u.role === 'DELIVERY_PERSON' ? '<a class="btn ghost" href="/delivery.html">Deliveries</a>' : '';
    html = `${panel} <span class="small">Hi, ${esc(u.name)}</span> <button class="btn ghost sm" onclick="logout()">Log out</button>`;
  }
  $('#authArea').innerHTML = html;
}

function showView(name) {
  ['Restaurants', 'Menu', 'Orders'].forEach(v => { $('#view' + v).hidden = v !== name; });
  window.scrollTo(0, 0);
}

const thumb = (url, emoji) =>
  url ? `<img src="${esc(url)}" alt="" loading="lazy" onerror="this.replaceWith(document.createTextNode('${emoji}'))">` : emoji;

// ------------------------------------------------------------ restaurants & menu
async function loadRestaurants() {
  showView('Restaurants');
  let list = [];
  try { list = await api('/restaurants?search=' + encodeURIComponent($('#search').value.trim())); }
  catch (e) { toast(e.message, true); }
  $('#restaurantGrid').innerHTML = list.length ? list.map(r => `
    <div class="card clickable" onclick="openRestaurant(${r.id})">
      <div class="thumb">${thumb(r.imageUrl, '🍽️')}</div>
      <div class="card-body">
        <h3>${esc(r.name)}</h3>
        <p class="muted small">${esc(r.cuisine || '')} · ⭐ ${Number(r.rating).toFixed(1)}</p>
        <p class="small">${esc(r.description || '')}</p>
      </div>
    </div>`).join('') : '<p class="muted">No restaurants found.</p>';
}

async function openRestaurant(id) {
  try {
    const [r, foods] = await Promise.all([api('/restaurants/' + id), api('/restaurants/' + id + '/foods')]);
    menuState = { r, foods, cat: null };
    showView('Menu');
    renderMenu();
  } catch (e) { toast(e.message, true); }
}

function setCat(id) { menuState.cat = id; renderMenu(); }

function renderMenu() {
  const { r, foods, cat } = menuState;
  const cats = [...new Map(foods.map(f => [f.category.id, f.category])).values()];
  const shown = foods.filter(f => cat === null || f.category.id === cat);
  $('#viewMenu').innerHTML = `
    <button class="btn ghost sm" onclick="loadRestaurants()">← All restaurants</button>
    <h2 style="margin-top:12px">${esc(r.name)}</h2>
    <p class="muted">${esc(r.cuisine || '')} · ⭐ ${Number(r.rating).toFixed(1)} · ${esc(r.address || '')}</p>
    <div class="chips">
      <button class="chip ${cat === null ? 'active' : ''}" onclick="setCat(null)">All</button>
      ${cats.map(c => `<button class="chip ${cat === c.id ? 'active' : ''}" onclick="setCat(${c.id})">${esc(c.name)}</button>`).join('')}
    </div>
    <div class="grid">${shown.map(f => `
      <div class="card">
        <div class="thumb" style="height:100px">${thumb(f.imageUrl, '🍲')}</div>
        <div class="card-body">
          <h3><span class="dot ${f.veg ? '' : 'nonveg'}" title="${f.veg ? 'Veg' : 'Non-veg'}"></span>${esc(f.name)}</h3>
          <p class="muted small">${esc(f.description || '')}</p>
          <div class="line" style="border:0;padding-bottom:0">
            <span class="price">${money(f.price)}</span>
            <button class="btn sm" onclick="addToCart(${f.id})">Add</button>
          </div>
        </div>
      </div>`).join('') || '<p class="muted">No items in this category.</p>'}
    </div>`;
}

// ------------------------------------------------------------ cart
async function loadCart() {
  cart = await api('/cart');
  $('#cartCount').textContent = cart.reduce((s, i) => s + i.quantity, 0);
}

async function addToCart(foodId) {
  if (!isCustomer()) return goLogin();
  try {
    try {
      await api('/cart', 'POST', { foodItemId: foodId, quantity: 1 });
    } catch (e) {
      if (!e.message.includes('another restaurant')) throw e;
      if (!confirm('Your cart has items from another restaurant. Clear it and add this item?')) return;
      await api('/cart', 'DELETE');
      await api('/cart', 'POST', { foodItemId: foodId, quantity: 1 });
    }
    await loadCart();
    toast('Added to cart');
  } catch (e) { toast(e.message, true); }
}

async function openCart() {
  if (!isCustomer()) return goLogin();
  try { await loadCart(); } catch (e) { return toast(e.message, true); }
  appliedCoupon = null;
  renderCart();
}

function cartTotals() {
  const subtotal = cart.reduce((s, i) => s + Number(i.foodItem.price) * i.quantity, 0);
  const discount = appliedCoupon ? Number(appliedCoupon.discount) : 0;
  return { subtotal, discount, total: subtotal - discount + (cart.length ? DELIVERY_FEE : 0) };
}

function renderCart() {
  if (!cart.length) return openModal('<h3>Your cart</h3><p class="muted">Your cart is empty. Pick something tasty!</p>');
  // keep what the user already typed when the modal re-renders
  const addr = $('#addr') ? $('#addr').value : (me && me.address) || '';
  const pm = document.querySelector('input[name=pm]:checked');
  const method = pm ? pm.value : 'COD';
  const t = cartTotals();

  openModal(`
    <h3>Your cart · ${esc(cart[0].foodItem.restaurant.name)}</h3>
    ${cart.map(i => `
      <div class="line">
        <div><span class="dot ${i.foodItem.veg ? '' : 'nonveg'}"></span>${esc(i.foodItem.name)}<br><span class="muted small">${money(i.foodItem.price)} each</span></div>
        <div class="qty">
          <button onclick="changeQty(${i.id}, ${i.quantity - 1})" aria-label="Decrease">−</button>
          <strong>${i.quantity}</strong>
          <button onclick="changeQty(${i.id}, ${i.quantity + 1})" aria-label="Increase">+</button>
        </div>
        <strong>${money(i.foodItem.price * i.quantity)}</strong>
      </div>`).join('')}

    <label for="coupon">Coupon code</label>
    <div class="row" style="gap:8px">
      <input id="coupon" value="${esc(appliedCoupon ? appliedCoupon.code : '')}" placeholder="e.g. WELCOME10" style="flex:3">
      <button class="btn ghost" style="flex:1" onclick="applyCoupon()">Apply</button>
    </div>

    <label for="addr">Delivery address</label>
    <textarea id="addr" rows="2" placeholder="House no., street, city">${esc(addr)}</textarea>

    <label>Payment method</label>
    <div>
      <label class="inline"><input type="radio" name="pm" value="COD" ${method === 'COD' ? 'checked' : ''}> Cash on delivery</label>
      <label class="inline"><input type="radio" name="pm" value="UPI" ${method === 'UPI' ? 'checked' : ''}> UPI</label>
      <label class="inline"><input type="radio" name="pm" value="CARD" ${method === 'CARD' ? 'checked' : ''}> Card</label>
    </div>

    <div class="sum" style="margin-top:14px">
      <div><span>Subtotal</span><span>${money(t.subtotal)}</span></div>
      ${t.discount ? `<div><span>Discount (${esc(appliedCoupon.code)})</span><span>− ${money(t.discount)}</span></div>` : ''}
      <div><span>Delivery fee</span><span>${money(DELIVERY_FEE)}</span></div>
      <div class="total"><span>Total</span><span>${money(t.total)}</span></div>
    </div>
    <button class="btn" style="width:100%;margin-top:14px" onclick="placeOrder()">Place order</button>
    <button class="btn ghost sm" style="margin-top:8px" onclick="clearCart()">Clear cart</button>`);
}

async function changeQty(itemId, qty) {
  try {
    await api('/cart/' + itemId, 'PUT', { quantity: qty });
    appliedCoupon = null;      // totals changed, coupon must be re-applied
    await loadCart();
    renderCart();
  } catch (e) { toast(e.message, true); }
}

async function clearCart() {
  try { await api('/cart', 'DELETE'); await loadCart(); renderCart(); } catch (e) { toast(e.message, true); }
}

async function applyCoupon() {
  const code = $('#coupon').value.trim();
  if (!code) { appliedCoupon = null; return renderCart(); }
  try {
    appliedCoupon = await api('/coupons/validate?code=' + encodeURIComponent(code) + '&amount=' + cartTotals().subtotal);
    toast('Coupon applied');
  } catch (e) { appliedCoupon = null; toast(e.message, true); }
  renderCart();
}

async function placeOrder() {
  const address = $('#addr').value.trim();
  if (!address) return toast('Please enter a delivery address', true);
  const method = document.querySelector('input[name=pm]:checked').value;
  try {
    const order = await api('/orders', 'POST', {
      deliveryAddress: address, paymentMethod: method, couponCode: appliedCoupon ? appliedCoupon.code : null
    });
    appliedCoupon = null;
    await loadCart();
    if (method === 'COD') { closeModal(); toast('Order placed! 🎉'); showOrders(); }
    else openPay(order);
  } catch (e) { toast(e.message, true); }
}

// ------------------------------------------------------------ payment (demo gateway)
function openPay(order) {
  const upi = order.paymentMethod === 'UPI';
  openModal(`
    <h3>Pay ${money(order.total)}</h3>
    <p class="muted small">Order #${order.id} · Demo payment: no real charge is made and card details never leave your browser.</p>
    <form id="payForm">
      ${upi
        ? '<label for="upiId">UPI ID</label><input id="upiId" placeholder="name@bank" required pattern="[^@\\s]+@[^@\\s]+">'
        : `<label for="cardNo">Card number</label><input id="cardNo" inputmode="numeric" maxlength="19" placeholder="4111 1111 1111 1111" required pattern="[0-9 ]{12,19}">
           <div class="row"><div><label>Expiry</label><input placeholder="MM/YY" maxlength="5" required pattern="(0[1-9]|1[0-2])/[0-9]{2}"></div>
           <div><label>CVV</label><input type="password" maxlength="4" required pattern="[0-9]{3,4}" autocomplete="off"></div></div>`}
      <button class="btn" style="width:100%;margin-top:16px">Pay now</button>
      <button type="button" class="btn ghost" style="width:100%;margin-top:8px" onclick="closeModal();showOrders()">Pay later</button>
    </form>`);
  $('#payForm').onsubmit = async e => {
    e.preventDefault();
    const ref = upi ? $('#upiId').value.trim() : 'CARD-****' + $('#cardNo').value.replace(/\D/g, '').slice(-4);
    try {
      await api('/orders/' + order.id + '/pay', 'POST', { method: order.paymentMethod, reference: ref });
      closeModal();
      toast('Payment successful ✅');
      showOrders();
    } catch (err) { toast(err.message, true); }
  };
}

async function payLater(id) {
  try {
    const o = await api('/orders/' + id);
    openPay(o);
  } catch (e) { toast(e.message, true); }
}

// ------------------------------------------------------------ orders & tracking
async function showOrders() {
  if (!isCustomer()) return goLogin();
  closeModal();
  showView('Orders');
  $('#viewOrders').innerHTML = '<h2>My orders</h2><p class="muted">Loading…</p>';
  try {
    const list = await api('/orders');
    $('#viewOrders').innerHTML = '<h2>My orders</h2>' + (list.map(orderCard).join('') || '<p class="muted">You have not placed any orders yet.</p>');
  } catch (e) { toast(e.message, true); }
}

function orderCard(o) {
  const canPay = o.paymentStatus === 'PENDING' && o.paymentMethod !== 'COD' && o.status !== 'CANCELLED';
  const canCancel = o.status === 'PLACED' || o.status === 'CONFIRMED';
  return `
    <div class="order-card">
      <div class="order-head">
        <strong>#${o.id} · ${esc(o.restaurant.name)}</strong>
        <span class="badge ${o.status}">${LABELS[o.status]}</span>
      </div>
      <p class="muted small">${fmtDate(o.createdAt)}</p>
      <p>${o.items.map(i => `${esc(i.itemName)} × ${i.quantity}`).join(', ')}</p>
      <div class="order-head">
        <span><strong>${money(o.total)}</strong> · ${o.paymentMethod} <span class="badge ${o.paymentStatus}">${o.paymentStatus}</span></span>
        <span class="actions">
          <button class="btn sm" onclick="trackOrder(${o.id})">Track</button>
          ${canPay ? `<button class="btn sm" onclick="payLater(${o.id})">Pay now</button>` : ''}
          ${canCancel ? `<button class="btn ghost sm" onclick="cancelOrder(${o.id})">Cancel</button>` : ''}
        </span>
      </div>
    </div>`;
}

async function cancelOrder(id) {
  if (!confirm('Cancel this order?')) return;
  try { await api('/orders/' + id + '/cancel', 'POST'); toast('Order cancelled'); showOrders(); }
  catch (e) { toast(e.message, true); }
}

async function trackOrder(id) {
  openModal('<div id="trackBody"><p class="muted">Loading…</p></div>');
  const draw = async () => {
    try {
      const o = await api('/orders/' + id);
      const body = $('#trackBody');
      if (!body) return;
      const idx = STEPS.indexOf(o.status);
      body.innerHTML = `
        <h3>Order #${o.id} · ${esc(o.restaurant.name)}</h3>
        ${o.status === 'CANCELLED'
          ? '<p><span class="badge CANCELLED">Cancelled</span></p>'
          : `<div class="steps">${STEPS.map((s, i) => `
              <div class="step ${i < idx || o.status === 'DELIVERED' ? 'done' : i === idx ? 'active' : ''}">
                <div class="circle">${i < idx || o.status === 'DELIVERED' ? '✓' : i + 1}</div>${LABELS[s]}
              </div>`).join('')}</div>`}
        ${o.deliveryPerson && o.status === 'OUT_FOR_DELIVERY' ? `<p>🛵 <strong>${esc(o.deliveryPerson.name)}</strong> is on the way${o.deliveryPerson.phone ? ' · ' + esc(o.deliveryPerson.phone) : ''}</p>` : ''}
        <p class="muted small">Last update: ${fmtDate(o.updatedAt)} · refreshes automatically</p>
        <div class="sum">
          ${o.items.map(i => `<div><span>${esc(i.itemName)} × ${i.quantity}</span><span>${money(i.price * i.quantity)}</span></div>`).join('')}
          ${Number(o.discount) ? `<div><span>Discount ${esc(o.couponCode || '')}</span><span>− ${money(o.discount)}</span></div>` : ''}
          <div><span>Delivery fee</span><span>${money(o.deliveryFee)}</span></div>
          <div class="total"><span>Total</span><span>${money(o.total)}</span></div>
        </div>
        <p class="small"><strong>Deliver to:</strong> ${esc(o.deliveryAddress)}</p>`;
      if (o.status === 'DELIVERED' || o.status === 'CANCELLED') clearInterval(trackTimer);
    } catch (e) { clearInterval(trackTimer); }
  };
  clearInterval(trackTimer);
  await draw();
  trackTimer = setInterval(draw, 8000);
}
