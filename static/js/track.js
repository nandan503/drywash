(function () {
  const trackForm = document.getElementById('trackForm');
  const bookingIdInput = document.getElementById('trackBookingId');
  const mobileInput = document.getElementById('trackMobile');
  const trackError = document.getElementById('trackError');
  const resultBox = document.getElementById('trackingResult');
  const payDialog = document.getElementById('trackPayDialog');
  const liveBadge = document.getElementById('liveStreamBadge');

  let activeBooking = null;
  let eventSource = null;
  let pollTimer = null;

  function stopLiveSync() {
    if (eventSource) {
      eventSource.close();
      eventSource = null;
    }
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
  }

  function startLiveSync(bookingId, mobile) {
    stopLiveSync();
    liveBadge.style.display = 'inline-flex';
    const params = new URLSearchParams();
    if (mobile) params.set('mobile', mobile);

    if ('EventSource' in window) {
      eventSource = new EventSource(`/api/track/stream/${encodeURIComponent(bookingId)}?${params.toString()}`);
      eventSource.onmessage = (ev) => {
        try {
          const parsed = JSON.parse(ev.data);
          if (parsed.booking) {
            if (!activeBooking || parsed.booking.status !== activeBooking.status || parsed.booking.updated_at !== activeBooking.updated_at) {
              activeBooking = parsed.booking;
              renderTracking(parsed.booking);
            }
          }
        } catch {}
      };
    }

    // Reliable fallback polling every 8 seconds
    pollTimer = setInterval(() => {
      lookupOrder(bookingId, mobile, true);
    }, 8000);
  }

  async function lookupOrder(bookingId, mobile, silent = false) {
    if (!silent) trackError.textContent = '';
    try {
      const params = new URLSearchParams({ booking_id: bookingId });
      if (mobile) params.set('mobile', mobile);
      const data = await window.DryWashUI.apiFetch(`/api/track?${params.toString()}`);
      const changed = !activeBooking || data.booking.updated_at !== activeBooking.updated_at;
      activeBooking = data.booking;
      if (changed || !silent) {
        renderTracking(data.booking);
      }
      if (!silent) {
        startLiveSync(bookingId, mobile);
      }
    } catch (err) {
      if (!silent) {
        stopLiveSync();
        liveBadge.style.display = 'none';
        resultBox.style.display = 'none';
        trackError.textContent = err.message;
        window.DryWashUI.toast(err.message, 'error');
      }
    }
  }

  function renderTracking(b) {
    resultBox.style.display = 'block';
    document.getElementById('resBookingId').textContent = b.booking_id;
    document.getElementById('resCustomerMeta').textContent = `${b.customer_name} • Pickup: ${b.pickup_address}`;
    document.getElementById('resStatusBadge').textContent = b.status;
    document.getElementById('resPaymentBadge').textContent = `Payment: ${b.payment_status}`;
    document.getElementById('cancelledBanner').style.display = b.status === 'Cancelled' ? 'block' : 'none';

    document.getElementById('stepperGrid').innerHTML = b.stages
      .map((st, idx) => {
        const cls = st.is_current ? 'current' : st.completed ? 'done' : '';
        const icon = st.completed ? '✓' : String(idx + 1);
        const ts = st.timestamp ? window.DryWashUI.formatDateTime(st.timestamp) : 'Pending';
        return `<div class="tracker-step ${cls}"><div class="step-dot">${icon}</div><strong>${st.name}</strong><time>${ts}</time></div>`;
      })
      .join('');

    document.getElementById('resItems').innerHTML = b.items
      .map((it) => `<div class="summary-line"><span>${it.service_name} &times; ${it.quantity}</span><strong>${window.DryWashUI.formatCurrency(it.line_total)}</strong></div>`)
      .join('');

    document.getElementById('resTotal').textContent = window.DryWashUI.formatCurrency(b.total_amount);
    document.getElementById('resPayMethod').textContent = b.payment_method;
    document.getElementById('resStaff').textContent = b.assigned_staff || 'Assigning valet';
    document.getElementById('resPickup').textContent = `${b.pickup_date} | ${b.pickup_slot_confirmed || b.pickup_time}`;
    document.getElementById('resDeliveryAddr').textContent = b.delivery_address || b.pickup_address;
    document.getElementById('resInvoiceLink').href = b.invoice_url;
    document.getElementById('resWhatsappLink').href = b.whatsapp_url;

    const cancelBtn = document.getElementById('resCancelBtn');
    cancelBtn.style.display = b.can_cancel ? 'inline-flex' : 'none';

    const payBtn = document.getElementById('resPayBtn');
    payBtn.style.display = b.status !== 'Cancelled' && b.payment_status !== 'Paid' ? 'inline-flex' : 'none';

    document.getElementById('resHistory').innerHTML = b.history
      .slice()
      .reverse()
      .map(
        (h) => `
          <div style="padding:11px 14px;border:1px solid var(--border);border-radius:10px;background:var(--bg-page);">
            <div style="display:flex;justify-content:space-between;gap:8px;">
              <strong>${h.status}</strong>
              <small style="color:var(--text-muted);">${window.DryWashUI.formatDateTime(h.created_at)}</small>
            </div>
            <div style="font-size:0.84rem;color:var(--text-muted);margin-top:3px;">${h.note || ''}</div>
          </div>
        `
      )
      .join('');
  }

  document.getElementById('resCancelBtn')?.addEventListener('click', async () => {
    if (!activeBooking) return;
    try {
      const res = await window.DryWashUI.apiFetch(`/api/bookings/${encodeURIComponent(activeBooking.booking_id)}/cancel`, {
        method: 'POST',
        body: JSON.stringify({ mobile: activeBooking.mobile, reason: 'Cancelled by customer from Track Order' }),
      });
      activeBooking = res.booking;
      renderTracking(res.booking);
      window.DryWashUI.toast(res.message, 'success');
    } catch (err) {
      window.DryWashUI.toast(err.message, 'error');
    }
  });

  document.getElementById('resPayBtn')?.addEventListener('click', async () => {
    if (!activeBooking) return;
    const intent = await window.DryWashUI.apiFetch('/api/payments/create-intent', {
      method: 'POST',
      body: JSON.stringify({
        booking_id: activeBooking.booking_id,
        mobile: activeBooking.mobile,
        payment_method: 'UPI',
      }),
    });
    document.getElementById('trackQrBox').innerHTML = intent.qr_svg || '';
    document.getElementById('trackUpiLink').href = intent.upi_uri;
    document.getElementById('trackPayDesc').textContent =
      `Amount: ${window.DryWashUI.formatCurrency(intent.amount)} • UPI ID: ${intent.upi_vpa}`;
    if (typeof payDialog.showModal === 'function') payDialog.showModal();
    else payDialog.setAttribute('open', 'open');
  });

  document.getElementById('trackConfirmPayBtn')?.addEventListener('click', async () => {
    if (!activeBooking) return;
    try {
      const res = await window.DryWashUI.apiFetch('/api/payments/confirm', {
        method: 'POST',
        body: JSON.stringify({
          booking_id: activeBooking.booking_id,
          mobile: activeBooking.mobile,
          payment_method: 'UPI',
        }),
      });
      activeBooking = res.booking;
      renderTracking(res.booking);
      if (typeof payDialog.close === 'function') payDialog.close();
      else payDialog.removeAttribute('open');
      window.DryWashUI.toast(`${res.message} Ref: ${res.transaction_ref}`, 'success');
    } catch (err) {
      window.DryWashUI.toast(err.message, 'error');
    }
  });

  document.getElementById('closeTrackPayDialog')?.addEventListener('click', () => {
    if (typeof payDialog.close === 'function') payDialog.close();
    else payDialog.removeAttribute('open');
  });

  if (trackForm) {
    trackForm.addEventListener('submit', (e) => {
      e.preventDefault();
      lookupOrder(bookingIdInput.value.trim(), mobileInput.value.trim(), false);
    });
    if (bookingIdInput.value.trim()) {
      lookupOrder(bookingIdInput.value.trim(), mobileInput.value.trim(), false);
    }
  }
  window.addEventListener('beforeunload', stopLiveSync);
})();
