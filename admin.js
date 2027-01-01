// Admin panel. All data comes from /api/admin/** (ADMIN role only).
const STATUSES = ['PLACED', 'CONFIRMED', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED'];
const cache = { orderFilter: '', foodRestaurant: '' };

document.addEventListener('DOMContentLoaded', () => {
  if (!requireRole('ADMIN')) return;
  $('#who').textContent = Auth.user.name;
  document.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => openTab(b.dataset.tab));
  openTab('dashboard');
});

const content = () => $('#content');
const tabs = { dashboard, orders, restaurants, categories, foods, customers, delivery, coupons, reports };

async function openTab(tab) {
  document.querySelectorAll('[data-tab]').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
  content().innerHTML = '<p class="muted">Loading…</p>';
  try { await tabs[tab](); } catch (e) { content().innerHTML = `<p class="error">${esc(e.message)}</p>`; }
}

// ------------------------------------------------------------ generic helpers
function table(headers, rows) {
  return `<div class="table-wrap"><table><thead><tr>${headers.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${
    rows.join('') || `<tr><td colspan="${headers.length}" class="muted">No records yet.</td></tr>`}</tbody></table></div>`;
}
const head = (title, btn) => `<div class="main-head"><h2>${title}</h2>${btn || ''}</div>`;
const stat = (label, value) => `<div class="stat"><div class="label">${label}</div><div class="value">${value}</div></div>`;
const flag = (on, yes = 'Active', no = 'Inactive') => `<span class="badge ${on ? 'on' : 'off'}">${on ? yes : no}</span>`;

function fieldHtml(f, v) {
  const val = v ?? f.default ?? '';
  const attrs = `name="${f.name}" id="f_${f.name}" ${f.required ? 'required' : ''}`;
  if (f.type === 'checkbox') {
    const on = v === undefined || v === null ? f.default !== false : v;
    return `<label class="inline"><input type="checkbox" ${attrs} ${on ? 'checked' : ''}> ${f.label}</label>`;
  }
  let input;
  if (f.type === 'select') {
    input = `<select ${attrs}>${f.options.map(o => `<option value="${esc(o.value)}" ${String(o.value) === String(val) ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}</select>`;
  } else if (f.type === 'textarea') {
    input = `<textarea ${attrs} rows="2">${esc(val)}</textarea>`;
  } else {
    input = `<input type="${f.type || 'text'}" ${attrs} value="${esc(val)}" ${f.step ? `step="${f.step}"` : ''} ${f.min !== undefined ? `min="${f.min}"` : ''} ${f.max !== undefined ? `max="${f.max}"` : ''}>`;
  }
  return `<label for="f_${f.name}">${f.label}${f.required ? ' *' : ''}</label>${input}`;
}

function formModal(title, fields, values, onSave) {
  openModal(`<h3>${title}</h3><form id="genForm">${fields.map(f => fieldHtml(f, values[f.name])).join('')}
    <button class="btn" style="width:100%;margin-top:16px">Save</button></form>`);
  $('#genForm').onsubmit = async e => {
    e.preventDefault();
    const data = {};
    for (const f of fields) {
      const el = e.target.elements[f.name];
      if (f.type === 'checkbox') data[f.name] = el.checked;
      else if (f.type === 'number' || f.numeric) data[f.name] = el.value === '' ? null : Number(el.value);
      else if (f.type === 'date') data[f.name] = el.value || null;
      else data[f.name] = el.value.trim();
    }
    try { await onSave(data); closeModal(); } catch (err) { toast(err.message, true); }
  };
}

async function remove(path, tab, what) {
  if (!confirm(`Delete this ${what}? This cannot be undone.`)) return;
  try { await api(path, 'DELETE'); toast('Deleted'); openTab(tab); } catch (e) { toast(e.message, true); }
}

// ------------------------------------------------------------ dashboard
async function dashboard() {
  const [d, list] = await Promise.all([api('/admin/dashboard'), api('/admin/orders')]);
  content().innerHTML = `${head('Dashboard')}
    <div class="stats">
      ${stat('Customers', d.totalUsers)}${stat('Restaurants', d.totalRestaurants)}${stat('Total orders', d.totalOrders)}
      ${stat('Revenue (delivered)', money(d.totalRevenue))}${stat('New orders', d.pendingOrders)}${stat('Delivery staff', d.deliveryPersons)}
    </div>
    <h3>Orders by status</h3>
    <p>${Object.entries(d.ordersByStatus).map(([s, n]) => `<span class="badge ${s}" style="margin-right:6px">${s.replaceAll('_', ' ')}: ${n}</span>`).join('')}</p>
    <h3 style="margin-top:20px">Recent orders</h3>
    ${table(['#', 'Customer', 'Restaurant', 'Total', 'Status', 'Placed'], list.slice(0, 8).map(o => `
      <tr><td>#${o.id}</td><td>${esc(o.customer.name)}</td><td>${esc(o.restaurant.name)}</td><td>${money(o.total)}</td>
      <td><span class="badge ${o.status}">${o.status.replaceAll('_', ' ')}</span></td><td>${fmtDate(o.createdAt)}</td></tr>`))}`;
}

// ------------------------------------------------------------ orders
async function orders() {
  const [list, staff] = await Promise.all([
    api('/admin/orders' + (cache.orderFilter ? '?status=' + cache.orderFilter : '')),
    api('/admin/delivery-persons')
  ]);
  const staffOpts = o => `<option value="">— unassigned —</option>` + staff.filter(s => s.active || (o.deliveryPerson && o.deliveryPerson.id === s.id))
    .map(s => `<option value="${s.id}" ${o.deliveryPerson && o.deliveryPerson.id === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('');

  content().innerHTML = `${head('Orders')}
    <div class="filters"><div><label for="ofilter">Filter by status</label>
      <select id="ofilter" onchange="cache.orderFilter=this.value;openTab('orders')">
        <option value="">All</option>${STATUSES.map(s => `<option ${cache.orderFilter === s ? 'selected' : ''}>${s}</option>`).join('')}
      </select></div></div>
    ${table(['#', 'Customer', 'Restaurant', 'Items', 'Total', 'Payment', 'Status', 'Delivery person'], list.map(o => {
      const done = o.status === 'DELIVERED' || o.status === 'CANCELLED';
      return `<tr>
        <td>#${o.id}<br><span class="muted small">${fmtDate(o.createdAt)}</span></td>
        <td>${esc(o.customer.name)}<br><span class="muted small">${esc(o.customer.phone || '')}</span><br><span class="muted small">${esc(o.deliveryAddress)}</span></td>
        <td>${esc(o.restaurant.name)}</td>
        <td>${o.items.map(i => `${esc(i.itemName)} × ${i.quantity}`).join('<br>')}</td>
        <td>${money(o.total)}${o.couponCode ? `<br><span class="muted small">${esc(o.couponCode)}</span>` : ''}</td>
        <td>${o.paymentMethod}<br><span class="badge ${o.paymentStatus}">${o.paymentStatus}</span></td>
        <td>${done ? `<span class="badge ${o.status}">${o.status}</span>`
          : `<select onchange="setStatus(${o.id}, this.value)">${STATUSES.map(s => `<option ${s === o.status ? 'selected' : ''}>${s}</option>`).join('')}</select>`}</td>
        <td>${done ? esc(o.deliveryPerson ? o.deliveryPerson.name : '—')
          : `<select onchange="assignOrder(${o.id}, this.value)">${staffOpts(o)}</select>`}</td>
      </tr>`; }))}`;
}

async function setStatus(id, status) {
  try { await api(`/admin/orders/${id}/status`, 'PUT', { status }); toast('Status updated'); } catch (e) { toast(e.message, true); }
  openTab('orders');
}
async function assignOrder(id, personId) {
  if (!personId) return;
  try { await api(`/admin/orders/${id}/assign`, 'PUT', { deliveryPersonId: Number(personId) }); toast('Delivery person assigned'); }
  catch (e) { toast(e.message, true); }
  openTab('orders');
}

// ------------------------------------------------------------ restaurants
const restaurantFields = [
  { name: 'name', label: 'Name', required: true },
  { name: 'cuisine', label: 'Cuisine' },
  { name: 'description', label: 'Description', type: 'textarea' },
  { name: 'address', label: 'Address' },
  { name: 'imageUrl', label: 'Image URL (optional)' },
  { name: 'rating', label: 'Rating (0–5)', type: 'number', step: '0.1', min: 0, max: 5, default: 4 },
  { name: 'active', label: 'Active (visible to customers)', type: 'checkbox' }
];

async function restaurants() {
  cache.restaurants = await api('/admin/restaurants');
  content().innerHTML = `${head('Restaurants', '<button class="btn" onclick="editRestaurant()">+ Add restaurant</button>')}
    ${table(['Name', 'Cuisine', 'Address', 'Rating', 'Status', ''], cache.restaurants.map(r => `
      <tr><td><strong>${esc(r.name)}</strong></td><td>${esc(r.cuisine || '')}</td><td>${esc(r.address || '')}</td>
      <td>⭐ ${Number(r.rating).toFixed(1)}</td><td>${flag(r.active)}</td>
      <td class="actions"><button class="btn ghost sm" onclick="editRestaurant(${r.id})">Edit</button>
      <button class="btn danger sm" onclick="remove('/admin/restaurants/${r.id}','restaurants','restaurant and its menu')">Delete</button></td></tr>`))}`;
}
function editRestaurant(id) {
  const cur = id ? cache.restaurants.find(r => r.id === id) : {};
  formModal(id ? 'Edit restaurant' : 'Add restaurant', restaurantFields, cur, async data => {
    await api(id ? '/admin/restaurants/' + id : '/admin/restaurants', id ? 'PUT' : 'POST', data);
    toast('Saved'); openTab('restaurants');
  });
}

// ------------------------------------------------------------ categories
async function categories() {
  cache.categories = await api('/admin/categories');
  content().innerHTML = `${head('Food categories', '<button class="btn" onclick="editCategory()">+ Add category</button>')}
    ${table(['Name', 'Description', ''], cache.categories.map(c => `
      <tr><td><strong>${esc(c.name)}</strong></td><td>${esc(c.description || '')}</td>
      <td class="actions"><button class="btn ghost sm" onclick="editCategory(${c.id})">Edit</button>
      <button class="btn danger sm" onclick="remove('/admin/categories/${c.id}','categories','category')">Delete</button></td></tr>`))}`;
}
function editCategory(id) {
  const cur = id ? cache.categories.find(c => c.id === id) : {};
  formModal(id ? 'Edit category' : 'Add category',
    [{ name: 'name', label: 'Name', required: true }, { name: 'description', label: 'Description' }], cur, async data => {
      await api(id ? '/admin/categories/' + id : '/admin/categories', id ? 'PUT' : 'POST', data);
      toast('Saved'); openTab('categories');
    });
}

// ------------------------------------------------------------ food items
async function foods() {
  const [list, rs, cs] = await Promise.all([
    api('/admin/foods' + (cache.foodRestaurant ? '?restaurantId=' + cache.foodRestaurant : '')),
    api('/admin/restaurants'), api('/admin/categories')]);
  Object.assign(cache, { foods: list, restaurants: rs, categories: cs });
  content().innerHTML = `${head('Food items', '<button class="btn" onclick="editFood()">+ Add food item</button>')}
    <div class="filters"><div><label for="ffilter">Restaurant</label>
      <select id="ffilter" onchange="cache.foodRestaurant=this.value;openTab('foods')"><option value="">All restaurants</option>
      ${rs.map(r => `<option value="${r.id}" ${String(cache.foodRestaurant) === String(r.id) ? 'selected' : ''}>${esc(r.name)}</option>`).join('')}</select></div></div>
    ${table(['Item', 'Restaurant', 'Category', 'Price', 'Type', 'Availability', ''], list.map(f => `
      <tr><td><strong>${esc(f.name)}</strong><br><span class="muted small">${esc(f.description || '')}</span></td>
      <td>${esc(f.restaurant.name)}</td><td>${esc(f.category.name)}</td><td>${money(f.price)}</td>
      <td>${f.veg ? '🟢 Veg' : '🔴 Non-veg'}</td><td>${flag(f.available, 'Available', 'Sold out')}</td>
      <td class="actions"><button class="btn ghost sm" onclick="editFood(${f.id})">Edit</button>
      <button class="btn danger sm" onclick="remove('/admin/foods/${f.id}','foods','food item')">Delete</button></td></tr>`))}`;
}
function editFood(id) {
  if (!cache.restaurants.length || !cache.categories.length) return toast('Add a restaurant and a category first', true);
  const cur = id ? cache.foods.find(f => f.id === id) : {};
  const values = id ? { ...cur, restaurantId: cur.restaurant.id, categoryId: cur.category.id } : {};
  const fields = [
    { name: 'name', label: 'Name', required: true },
    { name: 'description', label: 'Description', type: 'textarea' },
    { name: 'price', label: 'Price (₹)', type: 'number', step: '0.01', min: 0.01, required: true },
    { name: 'restaurantId', label: 'Restaurant', type: 'select', numeric: true, options: cache.restaurants.map(r => ({ value: r.id, label: r.name })) },
    { name: 'categoryId', label: 'Category', type: 'select', numeric: true, options: cache.categories.map(c => ({ value: c.id, label: c.name })) },
    { name: 'imageUrl', label: 'Image URL (optional)' },
    { name: 'veg', label: 'Vegetarian', type: 'checkbox' },
    { name: 'available', label: 'Available to order', type: 'checkbox' }
  ];
  formModal(id ? 'Edit food item' : 'Add food item', fields, values, async data => {
    await api(id ? '/admin/foods/' + id : '/admin/foods', id ? 'PUT' : 'POST', data);
    toast('Saved'); openTab('foods');
  });
}

// ------------------------------------------------------------ customers & delivery staff
async function toggleActive(id, active, tab) {
  try { await api(`/admin/users/${id}/active?active=${active}`, 'PUT'); toast(active ? 'Unblocked' : 'Blocked'); openTab(tab); }
  catch (e) { toast(e.message, true); }
}

async function customers() {
  const list = await api('/admin/customers');
  content().innerHTML = `${head('Customers')}
    ${table(['Name', 'Email', 'Phone', 'Address', 'Joined', 'Status', ''], list.map(u => `
      <tr><td><strong>${esc(u.name)}</strong></td><td>${esc(u.email)}</td><td>${esc(u.phone || '')}</td><td>${esc(u.address || '')}</td>
      <td>${fmtDate(u.createdAt)}</td><td>${flag(u.active, 'Active', 'Blocked')}</td>
      <td class="actions"><button class="btn ghost sm" onclick="toggleActive(${u.id}, ${!u.active}, 'customers')">${u.active ? 'Block' : 'Unblock'}</button>
      <button class="btn danger sm" onclick="remove('/admin/users/${u.id}','customers','customer')">Delete</button></td></tr>`))}`;
}

async function delivery() {
  const list = await api('/admin/delivery-persons');
  content().innerHTML = `${head('Delivery staff', '<button class="btn" onclick="addDelivery()">+ Add delivery person</button>')}
    ${table(['Name', 'Email', 'Phone', 'Status', ''], list.map(u => `
      <tr><td><strong>${esc(u.name)}</strong></td><td>${esc(u.email)}</td><td>${esc(u.phone || '')}</td><td>${flag(u.active, 'Active', 'Blocked')}</td>
      <td class="actions"><button class="btn ghost sm" onclick="toggleActive(${u.id}, ${!u.active}, 'delivery')">${u.active ? 'Block' : 'Unblock'}</button></td></tr>`))}`;
}
function addDelivery() {
  formModal('Add delivery person', [
    { name: 'name', label: 'Full name', required: true },
    { name: 'email', label: 'Email (login)', type: 'email', required: true },
    { name: 'password', label: 'Temporary password (min 6)', type: 'password', required: true },
    { name: 'phone', label: 'Phone', type: 'tel' }
  ], {}, async data => { await api('/admin/delivery-persons', 'POST', data); toast('Delivery person added'); openTab('delivery'); });
}

// ------------------------------------------------------------ coupons
async function coupons() {
  cache.coupons = await api('/admin/coupons');
  content().innerHTML = `${head('Coupons & discounts', '<button class="btn" onclick="editCoupon()">+ Add coupon</button>')}
    ${table(['Code', 'Discount', 'Min order', 'Max discount', 'Expires', 'Status', ''], cache.coupons.map(c => `
      <tr><td><strong>${esc(c.code)}</strong></td>
      <td>${c.discountType === 'PERCENT' ? Number(c.discountValue) + '%' : money(c.discountValue)}</td>
      <td>${c.minOrderAmount ? money(c.minOrderAmount) : '—'}</td><td>${c.maxDiscount ? money(c.maxDiscount) : '—'}</td>
      <td>${c.expiryDate || 'Never'}</td><td>${flag(c.active)}</td>
      <td class="actions"><button class="btn ghost sm" onclick="editCoupon(${c.id})">Edit</button>
      <button class="btn danger sm" onclick="remove('/admin/coupons/${c.id}','coupons','coupon')">Delete</button></td></tr>`))}`;
}
function editCoupon(id) {
  const cur = id ? cache.coupons.find(c => c.id === id) : {};
  formModal(id ? 'Edit coupon' : 'Add coupon', [
    { name: 'code', label: 'Code', required: true },
    { name: 'discountType', label: 'Type', type: 'select', options: [{ value: 'PERCENT', label: 'Percentage (%)' }, { value: 'FLAT', label: 'Flat amount (₹)' }] },
    { name: 'discountValue', label: 'Discount value', type: 'number', step: '0.01', min: 0.01, required: true },
    { name: 'minOrderAmount', label: 'Minimum order amount (₹)', type: 'number', step: '0.01', min: 0 },
    { name: 'maxDiscount', label: 'Max discount for % coupons (₹)', type: 'number', step: '0.01', min: 0 },
    { name: 'expiryDate', label: 'Expiry date', type: 'date' },
    { name: 'active', label: 'Active', type: 'checkbox' }
  ], cur, async data => {
    await api(id ? '/admin/coupons/' + id : '/admin/coupons', id ? 'PUT' : 'POST', data);
    toast('Saved'); openTab('coupons');
  });
}

// ------------------------------------------------------------ sales reports
const isoDay = d => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);

async function reports() {
  const to = cache.reportTo || isoDay(new Date());
  const from = cache.reportFrom || isoDay(new Date(Date.now() - 29 * 864e5));
  const r = await api(`/admin/reports/sales?from=${from}&to=${to}`);
  cache.report = r;
  const max = Math.max(1, ...r.daily.map(d => Number(d.revenue)));
  content().innerHTML = `${head('Sales reports')}
    <form class="filters" onsubmit="event.preventDefault();cache.reportFrom=$('#rf').value;cache.reportTo=$('#rt').value;openTab('reports')">
      <div><label for="rf">From</label><input type="date" id="rf" value="${from}" required></div>
      <div><label for="rt">To</label><input type="date" id="rt" value="${to}" required></div>
      <button class="btn">Run report</button>
      <button type="button" class="btn ghost" onclick="exportReport()">Export CSV</button>
    </form>
    <p class="muted small">Based on delivered orders between ${esc(r.from)} and ${esc(r.to)}.</p>
    <div class="stats">${stat('Orders', r.totalOrders)}${stat('Revenue', money(r.totalRevenue))}${stat('Average order', money(r.averageOrderValue))}</div>
    <h3>Daily revenue</h3>
    ${r.daily.length ? `<div class="bars">${r.daily.map(d => `<div class="bar" style="height:${Math.max(3, Number(d.revenue) / max * 100)}%" title="${esc(d.date)}: ${money(d.revenue)} (${d.orders} orders)"></div>`).join('')}</div>` : '<p class="muted">No delivered orders in this period.</p>'}
    <h3>By day</h3>${table(['Date', 'Orders', 'Revenue'], r.daily.map(d => `<tr><td>${esc(d.date)}</td><td>${d.orders}</td><td>${money(d.revenue)}</td></tr>`))}
    <h3>By restaurant</h3>${table(['Restaurant', 'Orders', 'Revenue'], r.byRestaurant.map(d => `<tr><td>${esc(d.restaurant)}</td><td>${d.orders}</td><td>${money(d.revenue)}</td></tr>`))}
    <h3>Top selling items</h3>${table(['Item', 'Quantity sold', 'Revenue'], r.topItems.map(d => `<tr><td>${esc(d.item)}</td><td>${d.quantity}</td><td>${money(d.revenue)}</td></tr>`))}`;
}

function exportReport() {
  const r = cache.report;
  if (!r) return;
  const q = v => '"' + String(v).replace(/"/g, '""') + '"';
  const lines = ['Date,Orders,Revenue', ...r.daily.map(d => [d.date, d.orders, d.revenue].map(q).join(','))];
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/csv' }));
  a.download = `sales-${r.from}-to-${r.to}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
}
