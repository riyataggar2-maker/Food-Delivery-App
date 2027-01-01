// Shared helpers used by every page.
const API = '/api';
const $ = (sel, root = document) => root.querySelector(sel);

const Auth = {
  get token() { return localStorage.getItem('token'); },
  get user() { try { return JSON.parse(localStorage.getItem('user')); } catch { return null; } },
  save(r) { localStorage.setItem('token', r.token); localStorage.setItem('user', JSON.stringify(r)); },
  clear() { localStorage.removeItem('token'); localStorage.removeItem('user'); }
};

async function api(path, method = 'GET', body) {
  const headers = { 'Content-Type': 'application/json' };
  if (Auth.token) headers.Authorization = 'Bearer ' + Auth.token;
  const res = await fetch(API + path, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });

  if (res.status === 401 && Auth.token) {          // token expired or account blocked
    Auth.clear();
    if (!location.pathname.endsWith('login.html')) location.href = '/login.html';
    throw new Error('Session expired. Please log in again.');
  }
  const text = await res.text();
  let data = null;
  if (text) { try { data = JSON.parse(text); } catch { data = text; } }
  if (!res.ok) throw new Error((data && data.error) || (res.status === 403 ? 'Not allowed' : 'Request failed (' + res.status + ')'));
  return data;
}

// Escape user-provided text before putting it into innerHTML (prevents XSS).
function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
const money = n => '₹' + Number(n || 0).toFixed(2);
const fmtDate = s => s ? new Date(s).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : '';
const debounce = (fn, ms = 300) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

function toast(msg, isError = false) {
  const box = $('#toast');
  if (!box) return alert(msg);
  const el = document.createElement('div');
  el.className = 'toast' + (isError ? ' err' : '');
  el.textContent = msg;
  box.appendChild(el);
  setTimeout(() => el.remove(), 3500);
}

let modalCloseHook = null;
function openModal(html) {
  $('#modalBody').innerHTML = html;
  $('#modal').hidden = false;
}
function closeModal() {
  $('#modal').hidden = true;
  $('#modalBody').innerHTML = '';
  if (modalCloseHook) modalCloseHook();
}

function requireRole(role) {
  const u = Auth.user;
  if (!u || !Auth.token || u.role !== role) { location.href = '/login.html'; return false; }
  return true;
}
function logout() { Auth.clear(); location.href = '/login.html'; }
function goLogin() { location.href = '/login.html'; }
