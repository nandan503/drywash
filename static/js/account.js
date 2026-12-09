(function () {
  document.getElementById('acctLoginForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await window.DryWashUI.apiFetch('/api/account/login', {
        method: 'POST',
        body: JSON.stringify({
          identifier: document.getElementById('acctLoginId').value.trim(),
          password: document.getElementById('acctLoginPw').value,
        }),
      });
      window.DryWashUI.toast('Signed in successfully!', 'success');
      window.location.href = '/dashboard';
    } catch (err) {
      window.DryWashUI.toast(err.message, 'error');
    }
  });

  document.getElementById('acctRegisterForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await window.DryWashUI.apiFetch('/api/account/register', {
        method: 'POST',
        body: JSON.stringify({
          name: document.getElementById('regName').value.trim(),
          mobile: document.getElementById('regMobile').value.trim(),
          email: document.getElementById('regEmail').value.trim(),
          default_address: document.getElementById('regAddress').value.trim(),
          password: document.getElementById('regPw').value,
          confirm_password: document.getElementById('regConfirmPw').value,
        }),
      });
      window.DryWashUI.toast('Customer account created!', 'success');
      window.location.href = '/dashboard';
    } catch (err) {
      window.DryWashUI.toast(err.message, 'error');
    }
  });

  const dlg = document.getElementById('custForgotDialog');
  document.getElementById('custForgotBtn')?.addEventListener('click', () => {
    if (typeof dlg.showModal === 'function') dlg.showModal();
    else dlg.setAttribute('open', 'open');
  });
  document.getElementById('closeCustForgot')?.addEventListener('click', () => {
    if (typeof dlg.close === 'function') dlg.close();
    else dlg.removeAttribute('open');
  });
  document.getElementById('custForgotForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const msg = document.getElementById('custForgotMsg');
    try {
      const res = await window.DryWashUI.apiFetch('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: document.getElementById('custForgotEmail').value.trim() }),
      });
      msg.style.color = '#0D9488';
      msg.textContent = res.message;
    } catch (err) {
      msg.style.color = '#EF4444';
      msg.textContent = err.message;
    }
  });
})();
