(function () {
  const form = document.getElementById('contactForm');
  if (!form) return;
  const btn = document.getElementById('contactSubmitBtn');
  const msgEl = document.getElementById('contactResultMsg');

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    msgEl.textContent = '';
    btn.disabled = true;
    btn.textContent = 'Sending...';
    try {
      const res = await window.DryWashUI.apiFetch('/api/contact', {
        method: 'POST',
        body: JSON.stringify({
          name: document.getElementById('cName').value.trim(),
          mobile: document.getElementById('cMobile').value.trim(),
          email: document.getElementById('cEmail').value.trim(),
          subject: document.getElementById('cSubject').value.trim(),
          message: document.getElementById('cMessage').value.trim(),
        }),
      });
      msgEl.style.color = '#0D9488';
      msgEl.textContent = res.message;
      window.DryWashUI.toast(res.message, 'success');
      form.reset();
    } catch (err) {
      msgEl.style.color = '#EF4444';
      msgEl.textContent = err.message;
      window.DryWashUI.toast(err.message, 'error');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Send Message';
    }
  });
})();
