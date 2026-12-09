(function () {
  const serviceEl = document.getElementById('calcService');
  const qtyEl = document.getElementById('calcQty');
  const deliveryEl = document.getElementById('calcDelivery');
  const couponEl = document.getElementById('calcCoupon');
  const applyBtn = document.getElementById('calcApplyCoupon');
  const couponMsg = document.getElementById('calcCouponMsg');
  const proceedBtn = document.getElementById('calcProceedBtn');
  if (!serviceEl) return;

  let activeDiscount = 0;
  let validatedCode = '';
  const taxRate = Number(window.DRYWASH_TAX_RATE || 5);

  function computeSubtotal() {
    const price = Number(serviceEl.selectedOptions[0]?.dataset.price || 0);
    const qty = Math.max(1, parseInt(qtyEl.value || '1', 10));
    return price * qty;
  }

  function render() {
    const subtotal = computeSubtotal();
    const deliveryFee = Number(deliveryEl.value || 0);
    const discount = Math.min(activeDiscount, subtotal);
    const taxable = Math.max(0, subtotal - discount + deliveryFee);
    const tax = taxable * (taxRate / 100);
    const total = taxable + tax;

    document.getElementById('calcSubtotal').textContent = window.DryWashUI.formatCurrency(subtotal);
    document.getElementById('calcDeliveryFee').textContent = window.DryWashUI.formatCurrency(deliveryFee);
    document.getElementById('calcDiscount').textContent = `-${window.DryWashUI.formatCurrency(discount)}`;
    document.getElementById('calcTax').textContent = window.DryWashUI.formatCurrency(tax);
    document.getElementById('calcTotal').textContent = window.DryWashUI.formatCurrency(total);

    const slug = serviceEl.selectedOptions[0]?.dataset.slug || '';
    const params = new URLSearchParams();
    if (slug) params.set('service', slug);
    if (validatedCode) params.set('coupon', validatedCode);
    proceedBtn.href = `/book?${params.toString()}`;
  }

  async function validateCoupon() {
    const code = couponEl.value.trim().toUpperCase();
    if (!code) {
      activeDiscount = 0;
      validatedCode = '';
      couponMsg.textContent = '';
      render();
      return;
    }
    try {
      const res = await window.DryWashUI.apiFetch('/api/coupons/validate', {
        method: 'POST',
        body: JSON.stringify({ code, subtotal: computeSubtotal() }),
      });
      activeDiscount = Number(res.discount_amount || 0);
      validatedCode = res.code;
      couponMsg.style.color = '#0D9488';
      couponMsg.textContent = res.message;
    } catch (err) {
      activeDiscount = 0;
      validatedCode = '';
      couponMsg.style.color = '#EF4444';
      couponMsg.textContent = err.message;
    }
    render();
  }

  serviceEl.addEventListener('change', () => (validatedCode ? validateCoupon() : render()));
  qtyEl.addEventListener('input', () => (validatedCode ? validateCoupon() : render()));
  deliveryEl.addEventListener('change', render);
  applyBtn.addEventListener('click', validateCoupon);
  render();
})();
