// "Order again", "You might like" and the help chat. Loaded after customer.js and reuses its globals
// (isCustomer, cart, loadCart, openCart, addToCart, trackOrder, payLater, showOrders, loadRestaurants).

// ------------------------------------------------------------ recommendations
const _loadRestaurants = loadRestaurants;
loadRestaurants = async function () {          // refresh the suggestions whenever the home view is shown
  await _loadRestaurants();
  loadRecos();
};

async function loadRecos() {
  const box = $('#recoBox');
  if (!box) return;
  if (!isCustomer() || $('#search').value.trim()) { box.hidden = true; return; }
  try {
    const [again, forYou] = await Promise.all([api('/recommendations/order-again'), api('/recommendations/for-you')]);
    if (!again.length && !forYou.length) { box.hidden = true; return; }
    box.innerHTML =
      (again.length ? `<h2>Order again</h2><div class="grid reco">${again.map(againCard).join('')}</div>` : '') +
      (forYou.length ? `<h2 style="margin-top:22px">You might like</h2><div class="grid reco">${forYou.map(likeCard).join('')}</div>` : '') +
      '<hr class="reco-sep">';
    box.hidden = false;
  } catch (e) { box.hidden = true; }              // suggestions are optional: never block the page
}

function againCard(o) {
  return `<div class="card"><div class="card-body">
    <h3>${esc(o.restaurantName)}</h3>
    <p class="muted small">${esc(o.summary)}</p>
    ${o.allAvailable ? '' : '<p class="small error">Some items are no longer available</p>'}
    <div class="line" style="border:0;padding-bottom:0"><span class="price">${money(o.total)}</span>
      <button class="btn sm" onclick="reorder(${o.orderId})">Order again</button></div>
  </div></div>`;
}

function likeCard(r) {
  const f = r.food;
  return `<div class="card"><div class="card-body">
    <h3><span class="dot ${f.veg ? '' : 'nonveg'}"></span>${esc(f.name)}</h3>
    <p class="muted small">${esc(f.restaurant.name)}</p>
    <p class="small reco-why">${esc(r.reason)}</p>
    <div class="line" style="border:0;padding-bottom:0"><span class="price">${money(f.price)}</span>
      <button class="btn sm" onclick="addToCart(${f.id})">Add</button></div>
  </div></div>`;
}

async function reorder(orderId) {
  if (cart.length && !confirm('Replace the items in your cart with this order?')) return;
  try {
    const r = await api('/recommendations/reorder/' + orderId, 'POST');
    if (r.skipped.length) toast('Not available now: ' + r.skipped.join(', '), true);
    await openCart();
  } catch (e) { toast(e.message, true); }
}

// ------------------------------------------------------------ help chat
const QUICK = ['Where is my order?', 'Cancel my order', 'Payment help', 'Offers and coupons'];

document.addEventListener('DOMContentLoaded', () => {
  $('#search').addEventListener('input', () => { if ($('#search').value.trim()) $('#recoBox').hidden = true; });
  if (!isCustomer()) return;

  const wrap = document.createElement('div');
  wrap.innerHTML = `
    <button id="chatFab" class="chat-fab" type="button" aria-label="Open help chat">💬 Help</button>
    <div id="chatPanel" class="chat-panel" hidden>
      <div class="chat-head"><strong>QuickBite Help</strong><button class="chat-x" type="button" aria-label="Close chat">×</button></div>
      <div id="chatLog" class="chat-log" aria-live="polite"></div>
      <div id="chatQuick" class="chat-quick">${QUICK.map(q => `<button type="button" class="chip">${esc(q)}</button>`).join('')}</div>
      <form id="chatForm" class="chat-form"><input id="chatInput" maxlength="300" placeholder="Ask about your order…" autocomplete="off"><button class="btn sm">Send</button></form>
    </div>`;
  document.body.appendChild(wrap);

  const panel = $('#chatPanel');
  let started = false;
  $('#chatFab').onclick = () => {
    panel.hidden = !panel.hidden;
    if (!panel.hidden && !started) { started = true; botSay('Hi! Ask me about your orders, payments, refunds or coupons.', []); }
    if (!panel.hidden) $('#chatInput').focus();
  };
  panel.querySelector('.chat-x').onclick = () => { panel.hidden = true; };
  $('#chatQuick').onclick = e => { if (e.target.matches('button')) send(e.target.textContent); };
  $('#chatForm').onsubmit = e => { e.preventDefault(); const v = $('#chatInput').value.trim(); if (v) send(v); };
});

function addMsg(html, who) {
  const log = $('#chatLog');
  const el = document.createElement('div');
  el.className = 'msg ' + who;
  el.innerHTML = html;
  log.appendChild(el);
  log.scrollTop = log.scrollHeight;
  return el;
}

function botSay(text, actions) {
  const el = addMsg(esc(text).replace(/\n/g, '<br>'), 'bot');
  if (actions && actions.length) {
    const row = document.createElement('div');
    row.className = 'actions';
    row.style.marginTop = '8px';
    actions.forEach(a => {
      const b = document.createElement('button');
      b.className = 'btn sm';
      b.textContent = a.label;
      b.onclick = () => runAction(a);
      row.appendChild(b);
    });
    el.appendChild(row);
  }
}

async function send(text) {
  $('#chatInput').value = '';
  addMsg(esc(text), 'me');
  try {
    const r = await api('/support/chat', 'POST', { message: text });
    botSay(r.reply, r.actions);
  } catch (e) { botSay('Sorry, something went wrong: ' + e.message, []); }
}

async function runAction(a) {
  if (a.type === 'track') return trackOrder(a.orderId);
  if (a.type === 'pay') return payLater(a.orderId);
  if (a.type === 'cancel') {
    if (!confirm('Cancel order #' + a.orderId + '?')) return;
    try {
      await api('/orders/' + a.orderId + '/cancel', 'POST');
      botSay('Order #' + a.orderId + ' has been cancelled.', []);
      if (!$('#viewOrders').hidden) showOrders();
    } catch (e) { botSay(e.message, []); }
  }
}
