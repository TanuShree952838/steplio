/* Site chrome: header scroll border, mobile drawer, "Start Learning", and the footer status dot.
   Everything is reached through data-action (see actions-registry.js); nothing is inline. */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);

  function onScroll() { $('site-header').classList.toggle('is-scrolled', window.scrollY > 4); }

  function setMenu(open) {
    const menu = $('mobile-menu'), btn = $('menu-btn');
    menu.classList.toggle('hidden', !open);
    btn.setAttribute('aria-expanded', String(open));
    btn.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    $('menu-ico-open').classList.toggle('hidden', open);
    $('menu-ico-close').classList.toggle('hidden', !open);
  }
  const toggleMenu = () => setMenu($('mobile-menu').classList.contains('hidden'));

  // Go to the home prompt and put the cursor in it.
  function startLearning() {
    setMenu(false);
    StepcheckRouter.navigate('/');
    requestAnimationFrame(() => { const t = $('topic-input'); if (t) { t.scrollIntoView({ block: 'center', behavior: 'smooth' }); t.focus({ preventScroll: true }); } });
  }

  function init() {
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setMenu(false); });
    $('mobile-menu').addEventListener('click', (e) => { if (e.target.closest('a[data-nav]')) setMenu(false); });
    window.matchMedia('(min-width: 768px)').addEventListener('change', (m) => { if (m.matches) setMenu(false); });
    StepcheckRouter.onShow(() => setMenu(false));
  }

  window.StepcheckChrome = { toggleMenu, startLearning, setMenu };
  init();
})();
