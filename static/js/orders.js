(function () {
  const container = document.getElementById('ordersListContainer');
  const form = document.getElementById('orderLookupForm');

  function renderOrders(orders) {
    if (!orders || orders.length === 0) {
      container.innerHTML = `
        <div class="card text-center">
          <h3 style="margin-bottom:8px;">No Orders Found</h3>
          <p style="color:var(--text-muted);margin-bottom:18px;">You don't have any DRY WASH bookings under these details yet.</p>
          <a class="btn btn-aqua btn-sm" href="/book">Book Your First Pickup</a>
        </div>
      `;
      return;
    }

    container.innerHTML = `
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Booking ID</th>
              <th>Services</th>
              <th>Pickup</th>
              <th>Status</th>
              <th>Payment</th>
              <th>Total</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            ${orders
              .map(
                (o) => `
              <tr>
                <td><strong>${o.booking_id}</strong><div style="font-size:0.76rem;color:var(--text-muted);">${window.DryWashUI.formatDateTime(o.created_at)}</div></td>
                <td>${o.service_summary} (${o.total_quantity})</td>
                <td>${o.pickup_date}<div style="font-size:0.76rem;color:var(--text-muted);">${o.pickup_time}</div></td>
                <td><span class="badge ${o.status === 'Cancelled' ? 'badge-danger' : 'badge-aqua'}">${o.status}</span></td>
                <td><span class="badge ${o.payment_status === 'Paid' ? 'badge-success' : 'badge-teal'}">${o.payment_status}</span><div style="font-size:0.75rem;color:var(--text-muted);">${o.payment_method}</div></td>
                <td><strong>${window.DryWashUI.formatCurrency(o.total_amount)}</strong></td>
                <td>
                  <div style="display:flex;gap:6px;flex-wrap:wrap;">
                    <a class="btn btn-navy btn-sm" href="/track?booking_id=${encodeURIComponent(o.booking_id)}&mobile=${encodeURIComponent(o.mobile)}">Track</a>
                    <a class="btn btn-outline btn-sm" href="${o.invoice_url}" target="_blank">Invoice</a>
                    ${o.can_cancel ? `<button type="button" class="btn btn-danger btn-sm cancel-ord-btn" data-id="${o.booking_id}" data-mobile="${o.mobile}">Cancel</button>` : ''}
                  </div>
                </td>
              </tr>
            `
              )
              .join('')}
          </tbody>
        </table>
      </div>
    `;

    container.querySelectorAll('.cancel-ord-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          const res = await window.DryWashUI.apiFetch(`/api/bookings/${encodeURIComponent(btn.dataset.id)}/cancel`, {
            method: 'POST',
            body: JSON.stringify({ mobile: btn.dataset.mobile, reason: 'Cancelled by customer from Order History' }),
          });
          window.DryWashUI.toast(res.message, 'success');
          if (window.DRYWASH_SIGNED_IN) loadSignedInOrders();
          else form?.dispatchEvent(new Event('submit'));
        } catch (err) {
          window.DryWashUI.toast(err.message, 'error');
        }
      });
    });
  }

  async function loadSignedInOrders() {
    try {
      const res = await window.DryWashUI.apiFetch('/api/orders/history', {
        method: 'POST',
        body: '{}',
      });
      renderOrders(res.orders);
    } catch (err) {
      container.innerHTML = `<p style="color:#EF4444;">${err.message}</p>`;
    }
  }

  if (form) {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const res = await window.DryWashUI.apiFetch('/api/orders/history', {
          method: 'POST',
          body: JSON.stringify({
            mobile: document.getElementById('ordMobile').value.trim(),
            email: document.getElementById('ordEmail').value.trim(),
          }),
        });
        renderOrders(res.orders);
      } catch (err) {
        window.DryWashUI.toast(err.message, 'error');
      }
    });
  }

  if (window.DRYWASH_SIGNED_IN) {
    loadSignedInOrders();
  }
})();
