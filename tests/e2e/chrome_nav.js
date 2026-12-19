/* Browser check for the site header and footer: every route, active link, drawer, anchors, no CSP violations. */
(async () => {
  const R = {};
  const $ = (id) => document.getElementById(id);
  const qa = (s) => [...document.querySelectorAll(s)];
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const csp = []; document.addEventListener('securitypolicyviolation', (e) => csp.push(e.violatedDirective));
  const errs = []; window.addEventListener('unhandledrejection', (e) => errs.push(String(e.reason))); window.addEventListener('error', (e) => errs.push(e.message));
  const shown = (el) => !!el && el.getClientRects().length > 0;
  try {
    R.width = window.innerWidth;
    R.brand = $('site-header').textContent.includes('Steplio') && !/stepcheck/i.test(document.body.innerText) && !/stepcheck/i.test(document.title);
    R.title = document.title;
    R.desktopNav = qa('#site-header nav[aria-label=Primary] a').filter(shown).map((a) => a.textContent.trim());
    R.ctaVisible = shown(qa('#site-header [data-action=startLearning]')[0]);
    R.menuBtnVisible = shown($('menu-btn'));
    R.streakVisible = shown($('streak-pill'));
    R.footerCols = qa('footer h2').map((h) => h.textContent.trim());
    R.footerLinks = qa('footer a[data-nav]').length;
    R.privacyBadge = document.querySelector('footer').textContent.includes('Guest-only · Data stays on your device');
    const cr = document.querySelector('#site-credit a');
    R.credit = !!cr && cr.textContent === 'Tanushree Sharma' && cr.href === 'https://www.linkedin.com/in/tanushree--sharma/' && cr.rel.includes('noopener') && !/All systems normal/.test(document.querySelector('footer').textContent);
    R.copyright = document.querySelector('footer').textContent.includes('© 2026 Steplio');
    R.seasonSlot = !!$('season-slot');
    // header border intensifies on scroll
    const bc = () => getComputedStyle($('site-header')).borderBottomColor;
    const before = bc(); window.scrollTo(0, 400); window.dispatchEvent(new Event('scroll')); await sleep(400);
    R.scrolled = { before, after: bc(), cls: $('site-header').classList.contains('is-scrolled') }; window.scrollTo(0, 0);
    // drawer
    if (R.menuBtnVisible) {
      $('menu-btn').click(); await sleep(50);
      R.drawer = { open: shown($('mobile-menu')), expanded: $('menu-btn').getAttribute('aria-expanded'), links: qa('#mobile-menu a').map((a) => a.textContent.trim()), cta: shown(qa('#mobile-menu [data-action=startLearning]')[0]) };
      qa('#mobile-menu a')[1].click(); await sleep(250);
      R.drawer.closedAfterNav = !shown($('mobile-menu')); R.drawer.path = location.pathname;
      StepcheckRouter.navigate('/'); await sleep(100);
    }
    // overflow check: nothing wider than the viewport
    R.noHScroll = document.documentElement.scrollWidth <= window.innerWidth;
    // every route renders and marks its link
    const routes = { '/': 'home-view', '/library': 'library-view', '/prompt-lab': 'prompt-lab-view', '/about': 'about-view', '/history': 'history-view' };
    R.routes = {};
    for (const [path, view] of Object.entries(routes)) {
      StepcheckRouter.navigate(path); await sleep(150);
      const act = qa('a.nav-link.is-active[data-nav]').map((a) => a.dataset.nav);
      R.routes[path] = { view: shown($(view)), active: act.includes(path) || path === '/history', title: /Steplio/.test(document.title), noHScroll: document.documentElement.scrollWidth <= window.innerWidth };
    }
    // footer anchors land on real elements
    R.anchors = {};
    for (const a of qa('footer a[data-nav*="#"]')) {
      const [path, hash] = a.dataset.nav.split('#');
      StepcheckRouter.navigate('/'); await sleep(60);
      a.click(); await sleep(250);
      R.anchors[a.dataset.nav] = { path: location.pathname === (path || '/'), target: !!$(hash) };
    }
    // Start Learning focuses the prompt, from another page
    StepcheckRouter.navigate('/about'); await sleep(100);
    if (R.menuBtnVisible) { $('menu-btn').click(); await sleep(50); }
    qa('[data-action=startLearning]').find(shown).click(); await sleep(400);
    R.drawerClosedAfterCta = !shown($('mobile-menu'));
    R.startLearning = { path: location.pathname, focused: document.activeElement && document.activeElement.id };
    // history page still has the Cloud Sync placeholder
    StepcheckRouter.navigate('/history'); await sleep(100);
    R.cloudSyncSoon = $('history-view').textContent.includes('Cloud Sync');
    R.inlineHandlers = qa('*').filter((e) => [...e.attributes].some((a) => /^on/i.test(a.name))).length;
  } catch (e) { R.error = String(e) + (e.stack || ''); }
  R.unhandled = errs; R.csp = csp;
  const p = document.createElement('pre'); p.id = 'RESULT'; p.textContent = JSON.stringify(R); document.body.appendChild(p);
})();
