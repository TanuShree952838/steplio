/* Declarative events. Markup says WHAT to do (data-action="name" data-args='[...]'); this file does it.
   One delegated listener per event type replaces inline onclick/oninput attributes, so the page needs no inline
   scripts and the Content-Security-Policy can refuse them. Only names registered below can run: markup (even
   markup built from model output) can never reach an arbitrary function. */
(function () {
  'use strict';
  const registry = Object.create(null);

  function register(map) { Object.keys(map).forEach((k) => { registry[k] = map[k]; }); }

  function parseArgs(el) {
    const raw = el.getAttribute('data-args');
    if (!raw) return [];
    try { const a = JSON.parse(raw); return Array.isArray(a) ? a : []; } catch (_e) { return []; }
  }

  function dispatch(attr, event) {
    const el = event.target && event.target.closest ? event.target.closest(`[${attr}]`) : null;
    if (!el) return;
    const fn = registry[el.getAttribute(attr)];
    if (typeof fn !== 'function') return;
    if (el.tagName === 'A' || el.tagName === 'BUTTON') { /* buttons keep their default (e.g. file pickers) */ }
    fn(...parseArgs(el), { el, event });
  }

  document.addEventListener('click', (e) => dispatch('data-action', e));
  document.addEventListener('input', (e) => dispatch('data-on-input', e));
  document.addEventListener('change', (e) => dispatch('data-on-change', e));
  document.addEventListener('keydown', (e) => dispatch('data-on-keydown', e));

  window.StepcheckActions = { register };
})();
