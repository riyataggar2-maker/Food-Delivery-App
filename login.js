function goHome(role) {
  location.href = role === 'ADMIN' ? '/admin.html' : role === 'DELIVERY_PERSON' ? '/delivery.html' : '/index.html';
}

document.addEventListener('DOMContentLoaded', () => {
  if (Auth.token && Auth.user) return goHome(Auth.user.role);

  const showTab = login => {
    $('#loginForm').hidden = !login;
    $('#regForm').hidden = login;
    $('#tabLogin').classList.toggle('active', login);
    $('#tabRegister').classList.toggle('active', !login);
  };
  $('#tabLogin').onclick = () => showTab(true);
  $('#tabRegister').onclick = () => showTab(false);

  $('#loginForm').onsubmit = async e => {
    e.preventDefault();
    try {
      const r = await api('/auth/login', 'POST', { email: $('#lEmail').value, password: $('#lPass').value });
      Auth.save(r);
      goHome(r.role);
    } catch (err) { toast(err.message, true); }
  };

  $('#regForm').onsubmit = async e => {
    e.preventDefault();
    try {
      const r = await api('/auth/register', 'POST', {
        name: $('#rName').value, email: $('#rEmail').value, password: $('#rPass').value,
        phone: $('#rPhone').value, address: $('#rAddr').value
      });
      Auth.save(r);
      goHome(r.role);
    } catch (err) { toast(err.message, true); }
  };
});
