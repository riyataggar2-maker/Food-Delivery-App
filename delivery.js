// Delivery person app: see assigned orders and move them to out-for-delivery / delivered.
document.addEventListener('DOMContentLoaded', () => {
  if (!requireRole('DELIVERY_PERSON')) return;
  $('#who').textContent = Auth.user.name;
  load();
  setInterval(load, 15000);
});

async function load() {
  try {
    const list = await api('/delivery/orders');
    const active = list.filter(o => o.status !== 'DELIVERED' && o.status !== 'CANCELLED');
    const past = list.filter(o => o.status === 'DELIVERED' || o.status === 'CANCELLED');
    $('#list').innerHTML =
      (active.map(card).join('') || '<p class="muted">No active deliveries. New assignments appear here automatically.</p>') +
      (past.length ? '<h3 style="margin-top:24px">Completed</h3>' + past.slice(0, 15).map(card).join('') : '');
  } catch (e) { toast(e.message, true); }
}

function card(o) {
  const collect = o.paymentMethod === 'COD' && o.paymentStatus === 'PENDING';
  let action = '';
  if (o.status === 'PLACED') action = '<span class="muted small">Waiting for the restaurant to confirm</span>';
  else if (o.status === 'CONFIRMED' || o.status === 'PREPARING')
    action = `<button class="btn" onclick="update(${o.id}, 'OUT_FOR_DELIVERY')">Picked up – start delivery</button>`;
  else if (o.status === 'OUT_FOR_DELIVERY')
    action = `<button class="btn" onclick="update(${o.id}, 'DELIVERED')">Mark as delivered</button>`;
  return `
    <div class="order-card">
      <div class="order-head"><strong>#${o.id} · ${esc(o.restaurant.name)}</strong><span class="badge ${o.status}">${o.status.replaceAll('_', ' ')}</span></div>
      <p class="small muted">Pickup: ${esc(o.restaurant.address || '—')}</p>
      <p><strong>${esc(o.customer.name)}</strong>${o.customer.phone ? ` · <a href="tel:${esc(o.customer.phone)}">${esc(o.customer.phone)}</a>` : ''}<br>${esc(o.deliveryAddress)}</p>
      <p class="small">${o.items.map(i => `${esc(i.itemName)} × ${i.quantity}`).join(', ')}</p>
      ${collect ? `<p><span class="badge PENDING">Collect cash: ${money(o.total)}</span></p>` : `<p class="small muted">${o.paymentMethod} · ${o.paymentStatus}</p>`}
      <div class="actions">${action}</div>
    </div>`;
}

async function update(id, status) {
  if (status === 'DELIVERED' && !confirm('Confirm that this order was delivered?')) return;
  try { await api(`/delivery/orders/${id}/status`, 'PUT', { status }); toast('Updated'); load(); }
  catch (e) { toast(e.message, true); }
}
