/* Tiny history-API router. Pages: /, /prompt-lab, /library, /about, /history.
 * The server returns index.html for these paths, so refresh and deep links work. */
(function () {
  'use strict';

  const routes = {};
  const titles = {
    '/': 'stepcheck.dev: Learn & Check',
    '/prompt-lab': 'Prompt Lab · stepcheck.dev',
    '/library': 'Explore Library · stepcheck.dev',
    '/about': 'About · stepcheck.dev',
    '/history': 'History & streak · stepcheck.dev',
  };

  const hooks = [];
  const original = { goHome: window.goHome, openPromptLab: window.openPromptLab };

  function currentPath() { return location.pathname.replace(/\/+$/, '') || '/'; }

  function parse(href) {
    const u = new URL(href, location.origin);
    return { path: u.pathname.replace(/\/+$/, '') || '/', hash: u.hash };
  }

  function register(path, show) { routes[path] = show; }

  function render(path, hash) {
    const show = routes[path] || routes['/'];
    const known = Boolean(routes[path]);
    try { hideError(); } catch (_e) { /* banner not present */ }
    window.StepcheckProgress && window.StepcheckProgress.hideAnalyzeError();
    show();
    updateTopNav(known ? path : '/');
    hooks.forEach((fn) => { try { fn(known ? path : '/'); } catch (_e) { /* a hook must not break navigation */ } });
    document.title = titles[known ? path : '/'];
    if (hash) {
      const el = document.getElementById(hash.slice(1));
      if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    }
    window.scrollTo(0, 0);
  }

  function navigate(target, opts = {}) {
    const { path, hash } = parse(target);
    if (currentPath() !== path || location.hash !== hash) {
      history[opts.replace ? 'replaceState' : 'pushState']({}, '', path + hash);
    }
    render(path, hash);
  }

  // Keep the URL in step when existing code switches views directly.
  function syncUrl(path) {
    if (currentPath() !== path) history.pushState({}, '', path);
    document.title = titles[path];
  }
  window.goHome = function (clear) { syncUrl('/'); original.goHome(clear); updateTopNav('/'); hooks.forEach((fn) => fn('/')); };
  window.openPromptLab = function () { syncUrl('/prompt-lab'); original.openPromptLab(); updateTopNav('/prompt-lab'); };

  document.addEventListener('click', (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = e.target.closest && e.target.closest('a[data-nav]');
    if (!a) return;
    e.preventDefault();
    navigate(a.getAttribute('data-nav'));
  });
  window.addEventListener('popstate', () => { const p = parse(location.href); render(p.path, p.hash); });

  register('/', () => original.goHome(false));
  register('/prompt-lab', () => original.openPromptLab());

  window.StepcheckRouter = { onShow: (fn) => hooks.push(fn), register, navigate, render, currentPath, start() { const p = parse(location.href); render(p.path, p.hash); } };
})();
