(function () {
  const form = document.getElementById('bookingForm');
  if (!form) return;

  const taxRate = Number(window.DRYWASH_TAX_RATE || 5);
  const rows = Array.from(document.querySelectorAll('.service-picker-row'));
  const deliveryEl = document.getElementById('delivery_preference');
  const paymentEl = document.getElementById('payment_method');
  const couponEl = document.getElementById('coupon_code');
  const applyCouponBtn = document.getElementById('applyCouponBtn');
  const couponStatusMsg = document.getElementById('couponStatusMsg');
  const pickupDateEl = document.getElementById('pickup_date');
  const pickupAddrEl = document.getElementById('pickup_address');
  const deliveryAddrEl = document.getElementById('delivery_address');
  const sameChk = document.getElementById('sameAsPickupChk');
  const pickupLatEl = document.getElementById('pickup_lat');
  const pickupLngEl = document.getElementById('pickup_lng');
  const gpsStatusEl = document.getElementById('gpsStatusText');
  const submitBtn = document.getElementById('submitBookingBtn');
  const dialog = document.getElementById('bookingSuccessDialog');

  const todayStr = new Date().toISOString().split('T')[0];
  pickupDateEl.min = todayStr;
  if (!pickupDateEl.value) pickupDateEl.value = todayStr;

  let appliedDiscount = 0;
  let appliedCode = '';
  let lastCreatedBooking = null;

  // Sync Delivery Address when "Same as Pickup" is checked
  function syncDeliveryAddress() {
    if (sameChk && sameChk.checked) {
      deliveryAddrEl.value = pickupAddrEl.value;
      deliveryAddrEl.readOnly = true;
    } else if (deliveryAddrEl) {
      deliveryAddrEl.readOnly = false;
    }
  }
  pickupAddrEl?.addEventListener('input', syncDeliveryAddress);
  sameChk?.addEventListener('change', syncDeliveryAddress);
  syncDeliveryAddress();

  // Saved addresses dropdown
  document.getElementById('savedAddressSelect')?.addEventListener('change', (e) => {
    const opt = e.target.selectedOptions[0];
    if (!opt || !opt.value) return;
    pickupAddrEl.value = opt.value;
    pickupLatEl.value = opt.dataset.lat || '';
    pickupLngEl.value = opt.dataset.lng || '';
    syncDeliveryAddress();
  });

  // Optional GPS access with explicit user click / permission
  document.getElementById('useGpsBtn')?.addEventListener('click', () => {
    if (!navigator.geolocation) {
      window.DryWashUI.toast('Geolocation is not supported by your browser.', 'error');
      return;
    }
    gpsStatusEl.textContent = 'Requesting browser GPS permission...';
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude.toFixed(6);
        const lng = pos.coords.longitude.toFixed(6);
        pickupLatEl.value = lat;
        pickupLngEl.value = lng;
        gpsStatusEl.textContent = `GPS pinned (${lat}, ${lng}). Please confirm your flat/house number above.`;
        if (!pickupAddrEl.value.trim()) {
          pickupAddrEl.value = `GPS Pin (${lat}, ${lng}) — Please add house/sector details`;
          syncDeliveryAddress();
        }
        window.DryWashUI.toast('GPS location attached.', 'success');
      },
      () => {
        gpsStatusEl.textContent = 'Location permission declined. Enter pickup address manually.';
        window.DryWashUI.toast('Location permission denied. Manual address works fine.', 'info');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  });

  // Optional interactive Leaflet map picker
  let mapInstance = null;
  let mapMarker = null;
  document.getElementById('toggleMapPickerBtn')?.addEventListener('click', () => {
    const wrap = document.getElementById('mapPickerWrap');
    const showing = wrap.style.display === 'none';
    wrap.style.display = showing ? 'block' : 'none';
    if (!showing) return;
    if (typeof window.L === 'undefined') {
      gpsStatusEl.textContent = 'Interactive map library unavailable offline; please enter address manually.';
      return;
    }
    if (!mapInstance) {
      const startLat = Number(pickupLatEl.value) || 28.5494;
      const startLng = Number(pickupLngEl.value) || 77.3670;
      mapInstance = window.L.map('pickupLeafletMap').setView([startLat, startLng], 13);
      window.L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors',
      }).addTo(mapInstance);
      mapInstance.on('click', (ev) => {
        const lat = ev.latlng.lat.toFixed(6);
        const lng = ev.latlng.lng.toFixed(6);
        pickupLatEl.value = lat;
        pickupLngEl.value = lng;
        if (mapMarker) mapMarker.setLatLng(ev.latlng);
        else mapMarker = window.L.marker(ev.latlng).addTo(mapInstance);
        gpsStatusEl.textContent = `Map pin selected: ${lat}, ${lng}`;
      });
    }
    setTimeout(() => mapInstance.invalidateSize(), 150);
  });

  function getSelectedItems() {
    const items = [];
    rows.forEach((row) => {
      const qty = Math.max(0, parseInt(row.querySelector('.qty-input').value || '0', 10));
      row.classList.toggle('selected', qty > 0);
      if (qty > 0) {
        items.push({
          service_id: Number(row.dataset.serviceId),
          name: row.dataset.serviceName,
          price: Number(row.dataset.price),
          quantity: qty,
        });
      }
    });
    return items;
  }

  function renderSummary() {
    const items = getSelectedItems();
    const summaryItemsEl = document.getElementById('summaryItems');
    let subtotal = 0;
    let totalQty = 0;

    if (items.length === 0) {
      summaryItemsEl.innerHTML = '<span>Select at least one service.</span>';
    } else {
      summaryItemsEl.innerHTML = items
        .map((it) => {
          const line = it.price * it.quantity;
          subtotal += line;
          totalQty += it.quantity;
          return `<div class="summary-line"><span>${it.name} &times; ${it.quantity}</span><strong>${window.DryWashUI.formatCurrency(line)}</strong></div>`;
        })
        .join('');
    }

    const deliveryFee = Number(deliveryEl.selectedOptions[0]?.dataset.fee || 0);
    const discount = Math.min(appliedDiscount, subtotal);
    const taxable = Math.max(0, subtotal - discount + deliveryFee);
    const tax = taxable * (taxRate / 100);
    const total = taxable + tax;

    document.getElementById('summaryQty').textContent = String(totalQty);
    document.getElementById('summarySubtotal').textContent = window.DryWashUI.formatCurrency(subtotal);
    document.getElementById('summaryDelivery').textContent = window.DryWashUI.formatCurrency(deliveryFee);
    document.getElementById('summaryDiscount').textContent = `-${window.DryWashUI.formatCurrency(discount)}`;
    document.getElementById('summaryTax').textContent = window.DryWashUI.formatCurrency(tax);
    document.getElementById('summaryTotal').textContent = window.DryWashUI.formatCurrency(total);
    return { items, subtotal };
  }

  async function validateCoupon(silent = false) {
    const { subtotal } = renderSummary();
    const code = couponEl.value.trim().toUpperCase();
    if (!code) {
      appliedDiscount = 0;
      appliedCode = '';
      couponStatusMsg.textContent = '';
      renderSummary();
      return;
    }
    if (subtotal <= 0) {
      if (!silent) window.DryWashUI.toast('Select a service before applying a coupon.', 'error');
      return;
    }
    try {
      const res = await window.DryWashUI.apiFetch('/api/coupons/validate', {
        method: 'POST',
        body: JSON.stringify({ code, subtotal }),
      });
      appliedDiscount = Number(res.discount_amount || 0);
      appliedCode = res.code;
      couponStatusMsg.style.color = '#0D9488';
      couponStatusMsg.textContent = res.message;
      if (!silent) window.DryWashUI.toast(res.message, 'success');
    } catch (err) {
      appliedDiscount = 0;
      appliedCode = '';
      couponStatusMsg.style.color = '#EF4444';
      couponStatusMsg.textContent = err.message;
      if (!silent) window.DryWashUI.toast(err.message, 'error');
    }
    renderSummary();
  }

  rows.forEach((row) => {
    const input = row.querySelector('.qty-input');
    row.querySelector('.qty-inc').addEventListener('click', () => {
      input.value = String(Math.min(500, parseInt(input.value || '0', 10) + 1));
      if (appliedCode) validateCoupon(true);
      else renderSummary();
    });
    row.querySelector('.qty-dec').addEventListener('click', () => {
      input.value = String(Math.max(0, parseInt(input.value || '0', 10) - 1));
      if (appliedCode) validateCoupon(true);
      else renderSummary();
    });
    input.addEventListener('input', () => (appliedCode ? validateCoupon(true) : renderSummary()));
  });

  deliveryEl.addEventListener('change', renderSummary);
  applyCouponBtn.addEventListener('click', () => validateCoupon(false));

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    document.querySelectorAll('.field-error').forEach((el) => (el.textContent = ''));
    const { items } = renderSummary();
    if (items.length === 0) {
      document.getElementById('err-items').textContent = 'Please select at least one service.';
      window.DryWashUI.toast('Please select at least one laundry service.', 'error');
      return;
    }

    const payload = {
      customer_name: document.getElementById('customer_name').value.trim(),
      mobile: document.getElementById('mobile').value.trim(),
      email: document.getElementById('email').value.trim(),
      pickup_address: pickupAddrEl.value.trim(),
      delivery_address: deliveryAddrEl.value.trim(),
      pickup_lat: pickupLatEl.value || null,
      pickup_lng: pickupLngEl.value || null,
      pickup_date: pickupDateEl.value,
      pickup_time: document.getElementById('pickup_time').value,
      delivery_preference: deliveryEl.value,
      payment_method: paymentEl.value,
      special_instructions: document.getElementById('special_instructions').value.trim(),
      coupon_code: appliedCode || couponEl.value.trim().toUpperCase(),
      items: items.map((i) => ({ service_id: i.service_id, quantity: i.quantity })),
    };

    submitBtn.disabled = true;
    submitBtn.textContent = 'Confirming Pickup...';

    try {
      const res = await window.DryWashUI.apiFetch('/api/bookings', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      const b = res.booking;
      lastCreatedBooking = b;

      document.getElementById('confirmedBookingId').textContent = b.booking_id;
      document.getElementById('confirmedMeta').textContent =
        `${b.customer_name} • ${b.pickup_date} (${b.pickup_time}) • ${window.DryWashUI.formatCurrency(b.total_amount)} (${b.payment_method})`;
      document.getElementById('confirmTrackLink').href = `/track?booking_id=${encodeURIComponent(b.booking_id)}&mobile=${encodeURIComponent(b.mobile)}`;
      document.getElementById('confirmInvoiceLink').href = b.invoice_url;
      document.getElementById('confirmWhatsappLink').href = b.whatsapp_url;

      const payPanel = document.getElementById('confirmedPaymentPanel');
      if (b.payment_method !== 'Cash on Delivery') {
        payPanel.style.display = 'block';
        document.getElementById('confirmedQrBox').innerHTML = b.qr_svg || '';
        document.getElementById('confirmUpiAppLink').href = b.upi_uri;
        document.getElementById('confirmedPayTitle').textContent = `${b.payment_method} — ${window.DryWashUI.formatCurrency(b.total_amount)}`;
      } else {
        payPanel.style.display = 'none';
      }

      if (typeof dialog.showModal === 'function') dialog.showModal();
      else dialog.setAttribute('open', 'open');
      window.DryWashUI.toast(`Booking ${b.booking_id} confirmed!`, 'success');
    } catch (err) {
      if (err.data && err.data.fields) {
        Object.entries(err.data.fields).forEach(([field, msg]) => {
          const el = document.getElementById(`err-${field}`);
          if (el) el.textContent = msg;
        });
      }
      window.DryWashUI.toast(err.message, 'error');
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = 'Confirm Pickup Booking';
    }
  });

  document.getElementById('confirmPayNowBtn')?.addEventListener('click', async () => {
    if (!lastCreatedBooking) return;
    try {
      const res = await window.DryWashUI.apiFetch('/api/payments/confirm', {
        method: 'POST',
        body: JSON.stringify({
          booking_id: lastCreatedBooking.booking_id,
          mobile: lastCreatedBooking.mobile,
          payment_method: lastCreatedBooking.payment_method,
        }),
      });
      window.DryWashUI.toast(`${res.message} Ref: ${res.transaction_ref}`, 'success');
      document.getElementById('confirmedPaymentPanel').style.display = 'none';
    } catch (err) {
      window.DryWashUI.toast(err.message, 'error');
    }
  });

  document.getElementById('closeConfirmDialog')?.addEventListener('click', () => {
    if (typeof dialog.close === 'function') dialog.close();
    else dialog.removeAttribute('open');
  });

  renderSummary();
  if (couponEl.value.trim()) validateCoupon(true);
})();
