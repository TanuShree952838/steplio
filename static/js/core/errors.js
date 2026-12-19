/* Last-resort error handling: nothing fails silently, nothing leaks internals to the user.
 * Details go to the console for developers; the page shows one short, calm message. */
(function () {
  'use strict';

  let lastShown = 0;
  const IGNORED = [/ResizeObserver loop/i, /^Script error\.?$/i];   // browser noise and cross-origin script errors

  function report(kind, err) {
    const msg = String((err && err.message) || err || '');
    if (IGNORED.some((re) => re.test(msg))) return;
    console.warn(`[stepcheck] ${kind}:`, err);
    const now = Date.now();
    if (now - lastShown < 8000) return;                         // never stack banners
    lastShown = now;
    if (typeof showError === 'function') {
      showError('Something went wrong', 'That did not work. Your saved progress is safe. Try again, or reload the page.');
    }
  }

  window.addEventListener('error', (e) => {
    if (e.target && e.target !== window) {                      // a script, image or stylesheet failed to load
      const src = e.target.src || e.target.href || '';
      if (/cdn\.tailwindcss\.com|cdn\.jsdelivr\.net/.test(src)) console.warn('[stepcheck] a CDN resource failed to load:', src);
      return;
    }
    report('error', e.error || e.message);
  });
  window.addEventListener('unhandledrejection', (e) => report('unhandled promise rejection', e.reason));

  // Run a UI action so that a bug in it shows the banner instead of breaking the page.
  function guard(fn, label) {
    return function (...args) {
      try {
        const r = fn.apply(this, args);
        if (r && typeof r.catch === 'function') return r.catch((err) => report(label || 'action', err));
        return r;
      } catch (err) { report(label || 'action', err); }
    };
  }

  window.StepcheckErrors = { report, guard };
})();
