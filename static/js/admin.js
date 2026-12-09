(function () {
  const csrfToken = window.DRYWASH_CSRF_TOKEN || '';
  const currentRole = window.DRYWASH_ADMIN_ROLE || 'STAFF';

  async function adminFetch(url, options = {}) {
    const headers = Object.assign(
      { 'X-CSRF-Token': csrfToken, 'Content-Type': 'application/json' },
      options.headers || {}
    );
    return window.DryWashUI.apiFetch(url, Object.assign({}, options, { headers }));
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function statusBadge(status) {
    if (status === 'Delivered') return `<span class="badge badge-success">${escapeHtml(status)}</span>`;
    if (status === 'Cancelled') return `<span class="badge badge-danger">${escapeHtml(status)}</span>`;
    if (status === 'Booking Received') return `<span class="badge badge-navy">${escapeHtml(status)}</span>`;
    return `<span class="badge badge-aqua">${escapeHtml(status)}</span>`;
  }

  const tabTitles = {
    overview: 'Dashboard Overview',
    bookings: 'Orders & Bookings',
    payments: 'Payments & Invoices',
    analytics: 'Reports & Analytics',
    customers: 'Customer Management',
    services: 'Services & Price Management',
    staff: 'Staff Accounts & Permissions',
    settings: 'Business Settings',
    coupons: 'Promotions & Coupons',
    messages: 'Contact Inbox',
  };

  const navBtns = document.querySelectorAll('.admin-nav button[data-tab]');
  navBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const tab = btn.dataset.tab;
      navBtns.forEach((b) => b.classList.toggle('active', b === btn));
      document.querySelectorAll('.admin-panel').forEach((p) => p.classList.toggle('active', p.id === `panel-${tab}`));
      document.getElementById('adminTabTitle').textContent = tabTitles[tab] || 'Dashboard';
    });
  });

  document.getElementById('adminLogoutBtn')?.addEventListener('click', async () => {
    await adminFetch('/api/admin/logout', { method: 'POST', body: '{}' });
    window.location.href = '/admin/login';
  });

  async function loadOverview() {
    const data = await adminFetch('/api/admin/overview');
    const m = data.metrics;
    document.getElementById('kpiTotal').textContent = m.total_orders;
    document.getElementById('kpiNew').textContent = m.new_bookings;
    document.getElementById('kpiPending').textContent = m.pending_orders;
    document.getElementById('kpiProcessing').textContent = m.processing_orders;
    document.getElementById('kpiReady').textContent = m.ready_for_delivery;
    document.getElementById('kpiCompleted').textContent = m.completed_orders;
    document.getElementById('kpiCancelled').textContent = m.cancelled_orders;
    document.getElementById('kpiCustomers').textContent = m.total_customers;
    document.getElementById('kpiRevenue').textContent =
      `${window.DryWashUI.formatCurrency(m.total_revenue)} (Paid: ${window.DryWashUI.formatCurrency(m.paid_revenue)} / Pending: ${window.DryWashUI.formatCurrency(m.pending_revenue)})`;
    document.getElementById('analyticsPaidSplit').textContent =
      `${window.DryWashUI.formatCurrency(m.paid_revenue)} / ${window.DryWashUI.formatCurrency(m.pending_revenue)}`;

    document.getElementById('navPendingBadge').textContent = m.pending_orders;
    document.getElementById('navMsgBadge').textContent = m.unread_messages;

    const revBody = document.getElementById('revenueByServiceBody');
    revBody.innerHTML =
      !data.revenue_by_service || data.revenue_by_service.length === 0
        ? '<tr><td colspan="3" style="color:var(--text-muted);">No orders recorded yet.</td></tr>'
        : data.revenue_by_service
            .map((r) => `<tr><td><strong>${escapeHtml(r.service_name)}</strong></td><td>${r.total_units}</td><td><strong>${window.DryWashUI.formatCurrency(r.revenue)}</strong></td></tr>`)
            .join('');

    const revPayBody = document.getElementById('revByPaymentBody');
    revPayBody.innerHTML =
      !data.revenue_by_payment_method || data.revenue_by_payment_method.length === 0
        ? '<tr><td colspan="2" style="color:var(--text-muted);">No revenue data yet.</td></tr>'
        : data.revenue_by_payment_method
            .map((r) => `<tr><td><strong>${escapeHtml(r.method)}</strong></td><td><strong>${window.DryWashUI.formatCurrency(r.revenue)}</strong></td></tr>`)
            .join('');

    const dailyChart = document.getElementById('dailyRevenueChart');
    const days = data.daily_revenue || [];
    const maxRev = Math.max(1, ...days.map((d) => Number(d.revenue || 0)));
    dailyChart.innerHTML = days
      .map((d) => {
        const pct = Math.round((Number(d.revenue || 0) / maxRev) * 100);
        return `
          <div class="bar-row">
            <span>${escapeHtml(d.date.slice(5))}</span>
            <div class="bar-track"><div class="bar-fill" style="width:${pct}%"></div></div>
            <strong style="text-align:right;">${window.DryWashUI.formatCurrency(d.revenue)}</strong>
          </div>
        `;
      })
      .join('');
  }

  async function loadBookings() {
    const params = new URLSearchParams();
    const q = document.getElementById('bookingSearchInput').value.trim();
    const status = document.getElementById('bookingStatusFilter').value;
    const payment = document.getElementById('bookingPaymentFilter').value;
    const pickupDate = document.getElementById('bookingDateFilter').value;
    if (q) params.set('q', q);
    if (status) params.set('status', status);
    if (payment) params.set('payment_status', payment);
    if (pickupDate) params.set('pickup_date', pickupDate);

    const data = await adminFetch(`/api/admin/bookings?${params.toString()}`);
    const list = data.bookings || [];

    const recentBody = document.getElementById('recentBookingsBody');
    recentBody.innerHTML =
      list.length === 0
        ? '<tr><td colspan="4" style="color:var(--text-muted);">No customer bookings yet.</td></tr>'
        : list
            .slice(0, 6)
            .map((b) => `<tr><td><strong>${escapeHtml(b.booking_id)}</strong></td><td>${escapeHtml(b.customer_name)}</td><td>${statusBadge(b.status)}</td><td><strong>${window.DryWashUI.formatCurrency(b.total_amount)}</strong></td></tr>`)
            .join('');

    const tbody = document.getElementById('adminBookingsBody');
    if (list.length === 0) {
      tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;padding:24px;color:var(--text-muted);">No matching bookings found.</td></tr>';
      return;
    }

    tbody.innerHTML = list
      .map(
        (b) => `
      <tr>
        <td><strong>${escapeHtml(b.booking_id)}</strong><div style="font-size:0.74rem;color:var(--text-muted);">${window.DryWashUI.formatDateTime(b.created_at)}</div></td>
        <td><strong>${escapeHtml(b.customer_name)}</strong><div style="font-size:0.79rem;color:var(--text-muted);">${escapeHtml(b.mobile)}</div></td>
        <td>${escapeHtml(b.service_summary)}<div style="font-size:0.76rem;color:var(--text-muted);">Qty: ${b.total_quantity}</div></td>
        <td>${escapeHtml(b.pickup_date)}<div style="font-size:0.76rem;color:var(--text-muted);">${escapeHtml(b.pickup_slot_confirmed || b.pickup_time)}</div></td>
        <td>${statusBadge(b.status)}</td>
        <td><span class="badge ${b.payment_status === 'Paid' ? 'badge-success' : 'badge-teal'}">${escapeHtml(b.payment_status)}</span><div style="font-size:0.74rem;color:var(--text-muted);">${escapeHtml(b.payment_method)}</div></td>
        <td><strong>${window.DryWashUI.formatCurrency(b.total_amount)}</strong></td>
        <td>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            ${
              b.status === 'Booking Received'
                ? `<button type="button" class="btn btn-aqua btn-sm quick-act" data-id="${escapeHtml(b.booking_id)}" data-act="accept">Accept</button>
                   <button type="button" class="btn btn-danger btn-sm quick-act" data-id="${escapeHtml(b.booking_id)}" data-act="reject">Reject</button>`
                : ''
            }
            <button type="button" class="btn btn-navy btn-sm manage-btn" data-id="${escapeHtml(b.booking_id)}">Manage</button>
          </div>
        </td>
      </tr>
    `
      )
      .join('');

    tbody.querySelectorAll('.quick-act').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          await adminFetch(`/api/admin/bookings/${encodeURIComponent(btn.dataset.id)}`, {
            method: 'PATCH',
            body: JSON.stringify({ action: btn.dataset.act }),
          });
          window.DryWashUI.toast(`Booking ${btn.dataset.id} updated.`, 'success');
          await refreshAll();
        } catch (err) {
          window.DryWashUI.toast(err.message, 'error');
        }
      });
    });

    tbody.querySelectorAll('.manage-btn').forEach((btn) => {
      btn.addEventListener('click', () => openManageModal(btn.dataset.id));
    });
  }

  const manageDialog = document.getElementById('manageBookingDialog');
  async function openManageModal(bookingId) {
    const res = await adminFetch(`/api/admin/bookings/${encodeURIComponent(bookingId)}`);
    const b = res.booking;
    document.getElementById('modalBookingTitle').textContent = `Manage ${b.booking_id}`;
    document.getElementById('modalBookingId').value = b.booking_id;
    document.getElementById('modalStatus').value = b.status;
    document.getElementById('modalPaymentStatus').value = b.payment_status;
    document.getElementById('modalStaff').value = b.assigned_staff || '';
    document.getElementById('modalConfirmedSlot').value = b.pickup_slot_confirmed || b.pickup_time || '';
    document.getElementById('modalDeliverySlot').value = b.delivery_slot_confirmed || '';
    document.getElementById('modalStatusNote').value = '';
    document.getElementById('modalAdminNotes').value = b.admin_notes || '';
    document.getElementById('modalInvoiceBtn').href = b.invoice_url;
    document.getElementById('modalWhatsappBtn').href = b.whatsapp_url;

    const gpsInfo = b.pickup_lat && b.pickup_lng ? ` (GPS: ${b.pickup_lat}, ${b.pickup_lng})` : '';
    document.getElementById('modalBookingDetails').innerHTML = `
      <div style="background:var(--bg-soft);padding:12px 14px;border-radius:10px;border:1px solid var(--border-accent);">
        <div><strong>Customer:</strong> ${escapeHtml(b.customer_name)} (${escapeHtml(b.mobile)})</div>
        <div><strong>Pickup:</strong> ${escapeHtml(b.pickup_address)}${escapeHtml(gpsInfo)}</div>
        <div><strong>Delivery:</strong> ${escapeHtml(b.delivery_address || b.pickup_address)}</div>
        <div><strong>Items:</strong> ${b.items.map((i) => `${escapeHtml(i.service_name)} × ${i.quantity}`).join(', ')}</div>
        <div><strong>Total:</strong> ${window.DryWashUI.formatCurrency(b.total_amount)} (${escapeHtml(b.payment_method)})</div>
      </div>
    `;
    if (typeof manageDialog.showModal === 'function') manageDialog.showModal();
    else manageDialog.setAttribute('open', 'open');
  }

  document.getElementById('closeManageDialog')?.addEventListener('click', () => {
    if (typeof manageDialog.close === 'function') manageDialog.close();
    else manageDialog.removeAttribute('open');
  });

  document.getElementById('manageBookingForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('modalBookingId').value;
    try {
      await adminFetch(`/api/admin/bookings/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: document.getElementById('modalStatus').value,
          payment_status: document.getElementById('modalPaymentStatus').value,
          assigned_staff: document.getElementById('modalStaff').value.trim(),
          pickup_slot_confirmed: document.getElementById('modalConfirmedSlot').value.trim(),
          delivery_slot_confirmed: document.getElementById('modalDeliverySlot').value.trim(),
          status_note: document.getElementById('modalStatusNote').value.trim(),
          admin_notes: document.getElementById('modalAdminNotes').value.trim(),
        }),
      });
      window.DryWashUI.toast(`Updated ${id}. Customer live tracking synced.`, 'success');
      if (typeof manageDialog.close === 'function') manageDialog.close();
      else manageDialog.removeAttribute('open');
      await refreshAll();
    } catch (err) {
      window.DryWashUI.toast(err.message, 'error');
    }
  });

  async function loadPayments() {
    const data = await adminFetch('/api/admin/payments');
    const tbody = document.getElementById('adminPaymentsBody');
    const txns = data.transactions || [];
    tbody.innerHTML =
      txns.length === 0
        ? '<tr><td colspan="5" style="color:var(--text-muted);">No payment transactions recorded yet.</td></tr>'
        : txns
            .map(
              (t) => `<tr><td><code>${escapeHtml(t.transaction_ref)}</code></td><td>${escapeHtml(t.booking_id)}</td><td>${escapeHtml(t.payment_method)}</td><td><strong>${window.DryWashUI.formatCurrency(t.amount)}</strong></td><td><span class="badge ${t.status === 'Paid' ? 'badge-success' : 'badge-teal'}">${escapeHtml(t.status)}</span></td></tr>`
            )
            .join('');
  }

  document.getElementById('recordPaymentForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const bid = document.getElementById('payBookingId').value.trim().toUpperCase();
    try {
      const res = await adminFetch(`/api/admin/payments/${encodeURIComponent(bid)}/record`, {
        method: 'POST',
        body: JSON.stringify({
          payment_method: document.getElementById('payMethod').value,
          payment_status: document.getElementById('payStatus').value,
          transaction_ref: document.getElementById('payRef').value.trim(),
        }),
      });
      window.DryWashUI.toast(res.message, 'success');
      e.target.reset();
      await refreshAll();
    } catch (err) {
      window.DryWashUI.toast(err.message, 'error');
    }
  });

  async function loadCustomers() {
    const q = document.getElementById('customerSearchInput').value.trim();
    const data = await adminFetch(`/api/admin/customers?q=${encodeURIComponent(q)}`);
    const tbody = document.getElementById('adminCustomersBody');
    const list = data.customers || [];
    tbody.innerHTML =
      list.length === 0
        ? '<tr><td colspan="6" style="color:var(--text-muted);">No customers yet.</td></tr>'
        : list
            .map(
              (c) => `
            <tr>
              <td><strong>${escapeHtml(c.name)}</strong><div style="font-size:0.76rem;color:var(--text-muted);">${escapeHtml(c.customer_uid)}</div></td>
              <td>${escapeHtml(c.mobile)}</td>
              <td>${escapeHtml(c.email)}</td>
              <td>${c.order_count}</td>
              <td><strong>${window.DryWashUI.formatCurrency(c.total_spent)}</strong></td>
              <td><button type="button" class="btn btn-outline btn-sm view-cust" data-id="${c.id}">View Orders</button></td>
            </tr>
          `
            )
            .join('');

    const custDialog = document.getElementById('customerDetailDialog');
    tbody.querySelectorAll('.view-cust').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const res = await adminFetch(`/api/admin/customers/${btn.dataset.id}`);
        document.getElementById('modalCustomerName').textContent = res.customer.name;
        document.getElementById('modalCustomerBody').innerHTML =
          res.bookings.length === 0
            ? '<p>No orders yet.</p>'
            : res.bookings
                .map((b) => `<div style="padding:10px;border:1px solid var(--border);border-radius:10px;margin-bottom:8px;"><strong>${escapeHtml(b.booking_id)}</strong> &bull; ${escapeHtml(b.status)} &bull; ${window.DryWashUI.formatCurrency(b.total_amount)}</div>`)
                .join('');
        if (typeof custDialog.showModal === 'function') custDialog.showModal();
        else custDialog.setAttribute('open', 'open');
      });
    });
    document.getElementById('closeCustomerDialog')?.addEventListener('click', () => {
      if (typeof custDialog.close === 'function') custDialog.close();
      else custDialog.removeAttribute('open');
    });
  }

  async function loadServices() {
    const data = await adminFetch('/api/admin/services');
    const tbody = document.getElementById('adminServicesBody');
    tbody.innerHTML = (data.services || [])
      .map(
        (s) => `
      <tr data-sid="${s.id}">
        <td><strong>${escapeHtml(s.name)}</strong><div style="font-size:0.76rem;color:var(--text-muted);">${escapeHtml(s.category)}</div></td>
        <td><input type="text" class="form-control svc-unit" value="${escapeHtml(s.unit)}" style="min-width:100px;"></td>
        <td><input type="number" step="0.01" class="form-control svc-price" value="${s.price}" style="min-width:100px;"></td>
        <td><input type="text" class="form-control svc-turn" value="${escapeHtml(s.turnaround)}" style="min-width:105px;"></td>
        <td><select class="form-control svc-act" style="min-width:100px;"><option value="1" ${s.is_active ? 'selected' : ''}>Active</option><option value="0" ${!s.is_active ? 'selected' : ''}>Disabled</option></select></td>
        <td>
          <div style="display:flex;gap:6px;">
            <button type="button" class="btn btn-aqua btn-sm save-svc">Save</button>
            <button type="button" class="btn btn-danger btn-sm del-svc">Delete</button>
          </div>
        </td>
      </tr>
    `
      )
      .join('');

    tbody.querySelectorAll('.save-svc').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const row = btn.closest('tr');
        try {
          const res = await adminFetch(`/api/admin/services/${row.dataset.sid}`, {
            method: 'PATCH',
            body: JSON.stringify({
              unit: row.querySelector('.svc-unit').value.trim(),
              price: Number(row.querySelector('.svc-price').value),
              turnaround: row.querySelector('.svc-turn').value.trim(),
              is_active: row.querySelector('.svc-act').value === '1',
            }),
          });
          window.DryWashUI.toast(res.message, 'success');
        } catch (err) {
          window.DryWashUI.toast(err.message, 'error');
        }
      });
    });

    tbody.querySelectorAll('.del-svc').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const row = btn.closest('tr');
        try {
          const res = await adminFetch(`/api/admin/services/${row.dataset.sid}`, { method: 'DELETE' });
          window.DryWashUI.toast(res.message, 'info');
          loadServices();
        } catch (err) {
          window.DryWashUI.toast(err.message, 'error');
        }
      });
    });
  }

  document.getElementById('addServiceForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const res = await adminFetch('/api/admin/services', {
        method: 'POST',
        body: JSON.stringify({
          name: document.getElementById('newSvcName').value.trim(),
          category: document.getElementById('newSvcCategory').value.trim(),
          price: Number(document.getElementById('newSvcPrice').value),
          unit: document.getElementById('newSvcUnit').value.trim(),
          turnaround: document.getElementById('newSvcTurn').value.trim(),
          tagline: document.getElementById('newSvcTag').value.trim(),
        }),
      });
      window.DryWashUI.toast(res.message, 'success');
      e.target.reset();
      loadServices();
    } catch (err) {
      window.DryWashUI.toast(err.message, 'error');
    }
  });

  async function loadStaff() {
    if (currentRole === 'STAFF') return;
    const data = await adminFetch('/api/admin/staff');
    const tbody = document.getElementById('adminStaffBody');
    tbody.innerHTML = (data.staff || [])
      .map(
        (u) => `
      <tr data-uid="${u.id}">
        <td><strong>${escapeHtml(u.name)}</strong><div style="font-size:0.75rem;color:var(--text-muted);">${escapeHtml(u.unique_uid)} &bull; ${escapeHtml(u.email)}</div></td>
        <td>
          ${
            u.role === 'SUPER_ADMIN'
              ? '<span class="badge badge-navy">SUPER_ADMIN</span>'
              : `<select class="form-control stf-role"><option value="STAFF" ${u.role === 'STAFF' ? 'selected' : ''}>STAFF</option><option value="ADMIN" ${u.role === 'ADMIN' ? 'selected' : ''}>ADMIN</option></select>`
          }
        </td>
        <td><input type="text" class="form-control stf-dept" value="${escapeHtml(u.department || 'Operations')}" ${u.role === 'SUPER_ADMIN' ? 'disabled' : ''}></td>
        <td>
          ${
            u.role === 'SUPER_ADMIN'
              ? '<span class="badge badge-success">Active</span>'
              : `<select class="form-control stf-act"><option value="1" ${u.is_active ? 'selected' : ''}>Active</option><option value="0" ${!u.is_active ? 'selected' : ''}>Disabled</option></select>`
          }
        </td>
        <td>${u.role === 'SUPER_ADMIN' ? '—' : '<button type="button" class="btn btn-aqua btn-sm save-stf">Save</button>'}</td>
      </tr>
    `
      )
      .join('');

    tbody.querySelectorAll('.save-stf').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const row = btn.closest('tr');
        try {
          const res = await adminFetch(`/api/admin/staff/${row.dataset.uid}`, {
            method: 'PATCH',
            body: JSON.stringify({
              role: row.querySelector('.stf-role').value,
              department: row.querySelector('.stf-dept').value.trim(),
              is_active: row.querySelector('.stf-act').value === '1',
            }),
          });
          window.DryWashUI.toast(res.message, 'success');
        } catch (err) {
          window.DryWashUI.toast(err.message, 'error');
        }
      });
    });
  }

  document.getElementById('createStaffForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const res = await adminFetch('/api/admin/staff', {
        method: 'POST',
        body: JSON.stringify({
          name: document.getElementById('stfName').value.trim(),
          email: document.getElementById('stfEmail').value.trim(),
          mobile: document.getElementById('stfMobile').value.trim(),
          role: document.getElementById('stfRole').value,
          department: document.getElementById('stfDept').value.trim(),
          password: document.getElementById('stfPw').value,
        }),
      });
      window.DryWashUI.toast(res.message, 'success');
      e.target.reset();
      loadStaff();
    } catch (err) {
      window.DryWashUI.toast(err.message, 'error');
    }
  });

  async function loadSettings() {
    if (currentRole === 'STAFF') return;
    const data = await adminFetch('/api/admin/settings');
    const s = data.settings || {};
    document.getElementById('setHours').value = s.operating_hours || '';
    document.getElementById('setTax').value = s.tax_rate_percent || '5.0';
    document.getElementById('setUpi').value = s.upi_vpa || '';
    document.getElementById('setPhone').value = s.business_phone || '';
    document.getElementById('setEmail').value = s.business_email || '';
    document.getElementById('setAddr').value = s.business_address || '';

    const p = data.providers || {};
    document.getElementById('providerStatusList').innerHTML = `
      <div style="display:flex;justify-content:space-between;"><span>SMTP Email Notifications</span><span class="badge ${p.smtp_configured ? 'badge-success' : 'badge-teal'}">${p.smtp_configured ? 'Configured' : 'Not Configured'}</span></div>
      <div style="display:flex;justify-content:space-between;"><span>WhatsApp Cloud API</span><span class="badge ${p.whatsapp_api_configured ? 'badge-success' : 'badge-teal'}">${p.whatsapp_api_configured ? 'Configured' : 'Click-to-Chat Mode'}</span></div>
      <div style="display:flex;justify-content:space-between;"><span>Online Payment Gateway Live Keys</span><span class="badge ${p.gateway_live_key_configured ? 'badge-success' : 'badge-aqua'}">${p.gateway_live_key_configured ? 'Live Configured' : 'Test Mode Active'}</span></div>
    `;
  }

  document.getElementById('settingsForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const res = await adminFetch('/api/admin/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          operating_hours: document.getElementById('setHours').value.trim(),
          tax_rate_percent: document.getElementById('setTax').value.trim(),
          upi_vpa: document.getElementById('setUpi').value.trim(),
          business_phone: document.getElementById('setPhone').value.trim(),
          business_email: document.getElementById('setEmail').value.trim(),
          business_address: document.getElementById('setAddr').value.trim(),
        }),
      });
      window.DryWashUI.toast(res.message, 'success');
    } catch (err) {
      window.DryWashUI.toast(err.message, 'error');
    }
  });

  async function loadCoupons() {
    if (currentRole === 'STAFF') return;
    const data = await adminFetch('/api/admin/coupons');
    const tbody = document.getElementById('adminCouponsBody');
    tbody.innerHTML = (data.coupons || [])
      .map(
        (c) => `
      <tr>
        <td><strong>${escapeHtml(c.code)}</strong></td>
        <td>${escapeHtml(c.title)}</td>
        <td>${c.discount_type === 'percent' ? `${c.discount_value}%` : `₹${c.discount_value}`}</td>
        <td><span class="badge ${c.is_active ? 'badge-success' : 'badge-danger'}">${c.is_active ? 'Active' : 'Disabled'}</span></td>
        <td><button type="button" class="btn btn-outline btn-sm toggle-cpn" data-id="${c.id}" data-act="${c.is_active ? '0' : '1'}">${c.is_active ? 'Disable' : 'Enable'}</button></td>
      </tr>
    `
      )
      .join('');
    tbody.querySelectorAll('.toggle-cpn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        await adminFetch(`/api/admin/coupons/${btn.dataset.id}`, {
          method: 'PATCH',
          body: JSON.stringify({ is_active: btn.dataset.act === '1' }),
        });
        window.DryWashUI.toast('Coupon updated.', 'success');
        loadCoupons();
      });
    });
  }

  document.getElementById('createCouponForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const res = await adminFetch('/api/admin/coupons', {
        method: 'POST',
        body: JSON.stringify({
          code: document.getElementById('newCouponCode').value.trim().toUpperCase(),
          title: document.getElementById('newCouponTitle').value.trim(),
          discount_type: document.getElementById('newCouponType').value,
          discount_value: Number(document.getElementById('newCouponValue').value),
          min_order_amount: Number(document.getElementById('newCouponMin').value),
          max_discount: Number(document.getElementById('newCouponMax').value),
        }),
      });
      window.DryWashUI.toast(res.message, 'success');
      e.target.reset();
      loadCoupons();
    } catch (err) {
      window.DryWashUI.toast(err.message, 'error');
    }
  });

  async function loadMessages() {
    const data = await adminFetch('/api/admin/messages');
    const tbody = document.getElementById('adminMessagesBody');
    const list = data.messages || [];
    tbody.innerHTML =
      list.length === 0
        ? '<tr><td colspan="5" style="color:var(--text-muted);">No contact messages yet.</td></tr>'
        : list
            .map(
              (m) => `
          <tr>
            <td style="font-size:0.79rem;">${window.DryWashUI.formatDateTime(m.created_at)}</td>
            <td><strong>${escapeHtml(m.name)}</strong><div style="font-size:0.78rem;color:var(--text-muted);">${escapeHtml(m.email)}</div></td>
            <td><strong>${escapeHtml(m.subject)}</strong><div style="font-size:0.82rem;color:var(--text-muted);">${escapeHtml(m.message)}</div></td>
            <td><span class="badge ${m.status === 'Resolved' ? 'badge-success' : 'badge-aqua'}">${escapeHtml(m.status)}</span></td>
            <td>
              <select class="form-control msg-sel" data-id="${m.id}" style="min-width:115px;">
                <option value="New" ${m.status === 'New' ? 'selected' : ''}>New</option>
                <option value="Reviewed" ${m.status === 'Reviewed' ? 'selected' : ''}>Reviewed</option>
                <option value="Resolved" ${m.status === 'Resolved' ? 'selected' : ''}>Resolved</option>
              </select>
            </td>
          </tr>
        `
            )
            .join('');
    tbody.querySelectorAll('.msg-sel').forEach((sel) => {
      sel.addEventListener('change', async () => {
        await adminFetch(`/api/admin/messages/${sel.dataset.id}`, {
          method: 'PATCH',
          body: JSON.stringify({ status: sel.value }),
        });
        window.DryWashUI.toast('Message status updated.', 'success');
        loadOverview();
      });
    });
  }

  async function refreshAll() {
    const tasks = [loadOverview(), loadBookings(), loadPayments(), loadCustomers(), loadServices(), loadMessages()];
    if (currentRole !== 'STAFF') {
      tasks.push(loadStaff(), loadSettings(), loadCoupons());
    }
    await Promise.all(tasks);
  }

  ['bookingSearchInput', 'bookingStatusFilter', 'bookingPaymentFilter', 'bookingDateFilter'].forEach((id) => {
    document.getElementById(id)?.addEventListener('input', loadBookings);
    document.getElementById(id)?.addEventListener('change', loadBookings);
  });
  document.getElementById('clearFiltersBtn')?.addEventListener('click', () => {
    document.getElementById('bookingSearchInput').value = '';
    document.getElementById('bookingStatusFilter').value = '';
    document.getElementById('bookingPaymentFilter').value = '';
    document.getElementById('bookingDateFilter').value = '';
    loadBookings();
  });
  document.getElementById('customerSearchInput')?.addEventListener('input', loadCustomers);
  document.getElementById('refreshAllBtn')?.addEventListener('click', refreshAll);

  refreshAll().catch((err) => window.DryWashUI.toast(err.message, 'error'));
})();
