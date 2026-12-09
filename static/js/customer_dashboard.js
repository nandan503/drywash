(function () {
  const csrfToken = window.DRYWASH_CSRF || '';

  async function custFetch(url, options = {}) {
    const headers = Object.assign({ 'X-CSRF-Token': csrfToken, 'Content-Type': 'application/json' }, options.headers || {});
    return window.DryWashUI.apiFetch(url, Object.assign({}, options, { headers }));
  }

  async function loadDashboard() {
    try {
      const data = await custFetch('/api/account/me');
      const c = data.customer;
      document.getElementById('dashWelcomeName').textContent = `Welcome, ${c.name}`;
      document.getElementById('dashActiveCount').textContent = (data.active_orders || []).length;
      document.getElementById('dashTotalCount').textContent = (data.orders || []).length;
      document.getElementById('dashAddressCount').textContent = (data.addresses || []).length;

      const ordersEl = document.getElementById('dashOrdersList');
      if (!data.orders || data.orders.length === 0) {
        ordersEl.innerHTML = '<p style="color:var(--text-muted);margin:0;">No bookings yet. Tap Book New Pickup to schedule your first order.</p>';
      } else {
        ordersEl.innerHTML = data.orders
          .slice(0, 6)
          .map(
            (o) => `
            <div style="padding:14px;border:1px solid var(--border);border-radius:12px;background:var(--bg-page);">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
                <strong>${o.booking_id}</strong>
                <span class="badge ${o.status === 'Cancelled' ? 'badge-danger' : 'badge-aqua'}">${o.status}</span>
              </div>
              <div style="font-size:0.86rem;color:var(--text-muted);margin:6px 0;">
                ${o.service_summary} (${o.total_quantity} items) &bull; ${o.pickup_date} &bull; <strong>${window.DryWashUI.formatCurrency(o.total_amount)}</strong> (${o.payment_status})
              </div>
              <div style="display:flex;gap:8px;flex-wrap:wrap;">
                <a class="btn btn-navy btn-sm" href="/track?booking_id=${encodeURIComponent(o.booking_id)}&mobile=${encodeURIComponent(o.mobile)}">Track Live</a>
                <a class="btn btn-outline btn-sm" href="${o.invoice_url}" target="_blank">Invoice</a>
                ${o.can_cancel ? `<button type="button" class="btn btn-danger btn-sm dash-cancel-btn" data-id="${o.booking_id}">Cancel</button>` : ''}
              </div>
            </div>
          `
          )
          .join('');

        ordersEl.querySelectorAll('.dash-cancel-btn').forEach((btn) => {
          btn.addEventListener('click', async () => {
            try {
              const res = await custFetch(`/api/bookings/${encodeURIComponent(btn.dataset.id)}/cancel`, {
                method: 'POST',
                body: JSON.stringify({ reason: 'Cancelled from Customer Dashboard' }),
              });
              window.DryWashUI.toast(res.message, 'success');
              loadDashboard();
            } catch (err) {
              window.DryWashUI.toast(err.message, 'error');
            }
          });
        });
      }

      const notifEl = document.getElementById('dashNotifications');
      notifEl.innerHTML =
        !data.notifications || data.notifications.length === 0
          ? '<p style="color:var(--text-muted);margin:0;">No notifications yet.</p>'
          : data.notifications
              .map(
                (n) => `
              <div style="padding:10px 12px;border:1px solid ${n.is_read ? 'var(--border)' : 'var(--border-accent)'};border-radius:10px;">
                <div style="display:flex;justify-content:space-between;gap:8px;">
                  <strong>${n.title}</strong>
                  <small style="color:var(--text-muted);">${window.DryWashUI.formatDateTime(n.created_at)}</small>
                </div>
                <div style="font-size:0.84rem;color:var(--text-muted);margin-top:3px;">${n.message}</div>
              </div>
            `
              )
              .join('');

      const addrEl = document.getElementById('dashAddressesList');
      addrEl.innerHTML =
        !data.addresses || data.addresses.length === 0
          ? '<p style="color:var(--text-muted);margin:0;">No saved addresses yet.</p>'
          : data.addresses
              .map(
                (a) => `
              <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding:10px 12px;border:1px solid var(--border);border-radius:10px;">
                <div>
                  <strong>${a.label}</strong>
                  <div style="font-size:0.84rem;color:var(--text-muted);">${a.address_line}</div>
                </div>
                <button type="button" class="btn btn-outline btn-sm del-addr-btn" data-id="${a.id}">Remove</button>
              </div>
            `
              )
              .join('');

      addrEl.querySelectorAll('.del-addr-btn').forEach((btn) => {
        btn.addEventListener('click', async () => {
          await custFetch(`/api/account/addresses/${btn.dataset.id}`, { method: 'DELETE' });
          window.DryWashUI.toast('Address removed.', 'info');
          loadDashboard();
        });
      });
    } catch {
      window.location.href = '/account';
    }
  }

  document.getElementById('addrGpsBtn')?.addEventListener('click', () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition((pos) => {
      document.getElementById('newAddrLat').value = pos.coords.latitude.toFixed(6);
      document.getElementById('newAddrLng').value = pos.coords.longitude.toFixed(6);
      window.DryWashUI.toast('GPS coordinates attached.', 'success');
    });
  });

  document.getElementById('addAddressForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await custFetch('/api/account/addresses', {
        method: 'POST',
        body: JSON.stringify({
          label: document.getElementById('newAddrLabel').value.trim(),
          address_line: document.getElementById('newAddrLine').value.trim(),
          latitude: document.getElementById('newAddrLat').value || null,
          longitude: document.getElementById('newAddrLng').value || null,
          is_default: true,
        }),
      });
      e.target.reset();
      window.DryWashUI.toast('Saved address added.', 'success');
      loadDashboard();
    } catch (err) {
      window.DryWashUI.toast(err.message, 'error');
    }
  });

  document.getElementById('markReadBtn')?.addEventListener('click', async () => {
    await custFetch('/api/account/notifications/read', { method: 'POST', body: '{}' });
    loadDashboard();
  });

  document.getElementById('dashLogoutBtn')?.addEventListener('click', async () => {
    await custFetch('/api/account/logout', { method: 'POST', body: '{}' });
    window.location.href = '/account';
  });

  loadDashboard();
  // Auto-sync live updates every 10 seconds while Customer Dashboard is open
  setInterval(loadDashboard, 10000);
})();
