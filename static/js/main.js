(function () {
  // Dismiss professional preloader screen smoothly
  const loader = document.getElementById('appLoader');
  if (loader) {
    const hide = () => loader.classList.add('hidden');
    if (document.readyState === 'complete') setTimeout(hide, 120);
    else window.addEventListener('load', () => setTimeout(hide, 120), { once: true });
    setTimeout(hide, 1500);
  }

  // Light / Dark theme switcher
  const themeBtns = [document.getElementById('themeToggleBtn'), document.getElementById('mobileThemeBtn')].filter(Boolean);
  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('drywash_theme', theme);
    themeBtns.forEach((btn) => {
      btn.textContent = theme === 'dark' ? '☀️' : '🌙';
      btn.setAttribute('aria-label', theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
    });
  }
  const savedTheme = localStorage.getItem('drywash_theme');
  const systemDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  applyTheme(savedTheme || (systemDark ? 'dark' : 'light'));
  themeBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const current = document.documentElement.getAttribute('data-theme') || 'light';
      applyTheme(current === 'dark' ? 'light' : 'dark');
    });
  });

  // Mobile navigation drawer
  const mobileBtn = document.getElementById('mobileMenuBtn');
  const mobileDrawer = document.getElementById('mobileDrawer');
  if (mobileBtn && mobileDrawer) {
    mobileBtn.addEventListener('click', () => {
      const open = mobileDrawer.classList.toggle('open');
      mobileBtn.setAttribute('aria-expanded', String(open));
    });
  }

  // Reveal animations
  const reveals = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window && reveals.length > 0) {
    const obs = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('visible');
            obs.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.08 }
    );
    reveals.forEach((el) => obs.observe(el));
  } else {
    reveals.forEach((el) => el.classList.add('visible'));
  }

  // Shared UI & API helpers
  window.DryWashUI = {
    toast(message, type = 'info') {
      let stack = document.getElementById('toastStack');
      if (!stack) {
        stack = document.createElement('div');
        stack.id = 'toastStack';
        stack.className = 'toast-stack';
        document.body.appendChild(stack);
      }
      const el = document.createElement('div');
      el.className = `toast ${type}`;
      el.textContent = message;
      stack.appendChild(el);
      setTimeout(() => {
        el.style.opacity = '0';
        setTimeout(() => el.remove(), 250);
      }, 4200);
    },

    formatCurrency(val) {
      const num = Number(val || 0);
      return `₹${num.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    },

    formatDateTime(iso) {
      if (!iso) return '—';
      const d = new Date(iso);
      if (Number.isNaN(d.getTime())) return iso;
      return d.toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    },

    async apiFetch(url, options = {}) {
      const headers = Object.assign({ 'Content-Type': 'application/json' }, options.headers || {});
      const resp = await fetch(url, Object.assign({ credentials: 'same-origin' }, options, { headers }));
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        const err = new Error(data.error || data.message || 'Request failed');
        err.data = data;
        err.status = resp.status;
        throw err;
      }
      return data;
    },
  };

  // Copy coupon buttons
  document.querySelectorAll('[data-copy-coupon]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const code = btn.getAttribute('data-copy-coupon');
      try {
        await navigator.clipboard.writeText(code);
        window.DryWashUI.toast(`Coupon ${code} copied.`, 'success');
      } catch {
        window.DryWashUI.toast(`Use coupon code: ${code}`, 'info');
      }
    });
  });

  // PWA Service Worker registration & Install App prompt
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {});
  }

  let deferredInstallPrompt = null;
  const installBtns = [document.getElementById('pwaInstallBtn'), document.getElementById('mobileInstallBtn')].filter(Boolean);
  const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;

  if (isIos && !isStandalone) {
    installBtns.forEach((b) => {
      b.style.display = 'inline-flex';
      b.addEventListener('click', () => {
        window.DryWashUI.toast('On iPhone/iPad: tap Share (⬆️) in Safari, then choose "Add to Home Screen".', 'info');
      });
    });
  }

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    installBtns.forEach((b) => {
      b.style.display = 'inline-flex';
    });
  });

  installBtns.forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!deferredInstallPrompt) return;
      deferredInstallPrompt.prompt();
      const choice = await deferredInstallPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        window.DryWashUI.toast('DRY WASH app installed!', 'success');
        installBtns.forEach((b) => (b.style.display = 'none'));
      }
      deferredInstallPrompt = null;
    });
  });
})();
