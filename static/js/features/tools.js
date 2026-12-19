/* Integrations: Google Calendar (link and .ics) and Google Meet (demo). Talks to /api/tools only; all text is
   inserted with textContent, and links are opened only when they point at calendar.google.com over https. */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const DEMO_NOTE = '[Demo Meet — add your own link]';
  let manifest = null;

  // ---------------- api ----------------
  async function loadTools() {
    if (manifest) return manifest;
    try {
      const r = await fetch('/api/tools');
      if (r.ok) manifest = (await r.json()).tools || [];
    } catch (_e) { /* offline: cards fall back to their default labels */ }
    return manifest || [];
  }

  async function execute(tool, action, params) {
    let r;
    try {
      r = await fetch(`/api/tools/${encodeURIComponent(tool)}/execute`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, params }),
      });
    } catch (_e) { return { ok: false, error: 'You seem to be offline. Try again when you are connected.' }; }
    let body = null;
    try { body = await r.json(); } catch (_e) { /* not JSON */ }
    if (r.status === 429) return { ok: false, error: 'Too many requests. Please wait a minute.' };
    if (!body || typeof body.ok !== 'boolean') return { ok: false, error: 'Something went wrong. Please try again.' };
    return body;
  }

  // ---------------- helpers ----------------
  function defaultStart() {                         // tomorrow 18:00 in the user's own time zone
    const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(18, 0, 0, 0);
    const p = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
  }
  function isoFromInput(v) { const d = new Date(v); return isNaN(d) ? null : d.toISOString(); }
  function safeCalendarUrl(u) {
    try { const x = new URL(u); return x.protocol === 'https:' && x.hostname === 'calendar.google.com' ? x.href : null; } catch (_e) { return null; }
  }
  // Returns 'opened', 'blocked' (pop-up blocker: the caller shows a plain link instead) or 'unsafe'.
  function openCalendar(u) {
    const s = safeCalendarUrl(u);
    if (!s) return 'unsafe';
    return window.open(s, '_blank', 'noopener,noreferrer') ? 'opened' : 'blocked';
  }
  function say(node, text, url) {
    node.textContent = text;
    if (!url) return;
    const a = el('a', 'ml-1 text-m3-blue underline', 'Open Google Calendar');
    a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer';
    node.appendChild(a);
  }
  function download(name, text) {
    const url = URL.createObjectURL(new Blob([text], { type: 'text/calendar;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url; a.download = String(name).replace(/[^a-z0-9._-]/gi, '-'); document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
  async function copy(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch (_e) { return false; }
  }
  function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  const BTN = 'px-3.5 py-1.5 rounded-full text-xs font-semibold';
  const PRIMARY = `${BTN} text-white bg-m3-blue hover:bg-m3-blueHover`;
  const SECOND = `${BTN} bg-m3-surface border border-m3-border hover:border-m3-blue`;

  // ---------------- schedule form (used in the takeaway and on the Integrations card) ----------------
  /* Returns { button, panel }. The panel is an inline form, not a modal. */
  function scheduleControl(getTitle, opts = {}) {
    const panel = el('div', 'hidden w-full p-4 rounded-2xl bg-m3-bg border border-m3-border space-y-3');
    panel.dataset.role = 'schedule-panel';
    const button = el('button', opts.tonal ? SECOND : PRIMARY, 'Schedule Study Session');
    button.type = 'button';
    button.setAttribute('aria-expanded', 'false');

    const when = el('input', 'w-full sm:w-auto px-3 py-2 rounded-xl border border-m3-border bg-m3-surface text-sm');
    when.type = 'datetime-local'; when.value = defaultStart(); when.setAttribute('aria-label', 'Start time');
    const dur = { v: 15 };
    const chips = el('div', 'flex gap-1.5', null);
    [15, 30].forEach((m) => {
      const c = el('button', '', `${m} min`); c.type = 'button'; c.dataset.minutes = String(m);
      const paint = () => { c.className = `px-3 py-1.5 rounded-full text-xs ${dur.v === m ? 'font-semibold bg-m3-blue text-white' : 'bg-m3-surface border border-m3-border text-m3-muted'}`; c.setAttribute('aria-pressed', String(dur.v === m)); };
      c.onclick = () => { dur.v = m; chips.querySelectorAll('button').forEach((b) => b._paint()); };
      c._paint = paint; paint(); chips.appendChild(c);
    });
    const top = el('div', 'flex flex-wrap items-center gap-2.5');
    top.append(when, chips);

    const msg = el('p', 'text-xs text-m3-muted'); msg.setAttribute('role', 'status'); msg.setAttribute('aria-live', 'polite');
    const actions = el('div', 'flex flex-wrap items-center gap-2');
    const gcal = el('button', PRIMARY, 'Add to Google Calendar'); gcal.type = 'button';
    const ics = el('button', SECOND, 'Download .ics'); ics.type = 'button';
    actions.append(gcal, ics);

    async function build() {
      const start = isoFromInput(when.value);
      if (!start) { msg.textContent = 'Pick a start time first.'; return null; }
      msg.textContent = 'Preparing...';
      const res = await execute('google_calendar', 'create_study_event', {
        title: `Study: ${getTitle() || 'my lesson'}`.slice(0, 120), start_iso: start, duration_minutes: dur.v,
        notes: opts.notes ? String(opts.notes()).slice(0, 500) : 'Revisit the key steps and redo the quick check.',
      });
      if (!res.ok) { msg.textContent = res.error || 'Could not prepare the event.'; return null; }
      msg.textContent = '';
      return res.data;
    }
    gcal.onclick = async () => {
      const d = await build(); if (!d) return;
      const o = openCalendar(d.google_calendar_url);
      if (o === 'opened') msg.textContent = 'Google Calendar opened in a new tab. Press Save there to keep it.';
      else if (o === 'blocked') say(msg, 'Your browser blocked the new tab.', safeCalendarUrl(d.google_calendar_url));
      else msg.textContent = 'The calendar link looked unsafe, so it was not opened.';
    };
    ics.onclick = async () => {
      const d = await build(); if (!d) return;
      download(d.ics_filename, d.ics); msg.textContent = 'Downloaded. Open the file to add it to any calendar app.';
    };
    panel.append(top, actions, msg);
    button.onclick = () => {
      const open = panel.classList.contains('hidden');
      panel.classList.toggle('hidden', !open);
      button.setAttribute('aria-expanded', String(open));
      if (open) when.focus();
    };
    return { button, panel };
  }

  // ---------------- Integrations panel ----------------
  function badge(text, ready) {
    return el('span', `px-2 py-0.5 rounded-full text-[10px] font-bold ${ready ? 'bg-m3-greenSoft text-m3-green' : 'bg-m3-amberSoft text-m3-amberText'}`, text);
  }
  function card(icon, title, blurb, status, ready) {
    const c = el('div', 'bg-m3-surface border border-m3-border rounded-2xl p-4 space-y-3');
    const h = el('div', 'flex items-center gap-2.5');
    h.appendChild(el('span', 'material-symbols-outlined text-m3-blue', icon));
    h.appendChild(el('h3', 'font-display text-sm font-bold text-m3-text flex-1', title));
    h.appendChild(badge(status, ready));
    c.append(h, el('p', 'text-xs text-m3-muted', blurb));
    return c;
  }

  async function renderPanel(host) {
    if (!host) return;
    const tools = await loadTools();
    const by = Object.fromEntries(tools.map((t) => [t.name, t]));
    host.innerHTML = '';
    const head = el('div', 'mb-3');
    head.append(el('h2', 'font-display text-base font-bold text-m3-text', 'Connect tools'),
      el('p', 'text-xs text-m3-muted mt-0.5', 'Turn a lesson into a study session. Nothing is saved here and nobody is invited. You stay in control.'));
    const grid = el('div', 'grid grid-cols-1 md:grid-cols-2 gap-4');

    const cal = by.google_calendar;
    const calCard = card('event', 'Google Calendar', 'Make a Google Calendar link or an .ics file for a study session. No sign-in needed.',
      cal ? cal.status : 'Ready (Link/ICS)', true);
    const topic = el('input', 'w-full px-3 py-2 rounded-xl border border-m3-border bg-m3-surface text-sm');
    topic.type = 'text'; topic.maxLength = 100; topic.value = (typeof state !== 'undefined' && state.analysis && state.analysis.topic_title) || ''; topic.placeholder = 'What will you study?'; topic.setAttribute('aria-label', 'Study topic');
    const sc = scheduleControl(() => topic.value.trim(), { tonal: false });
    sc.panel.classList.remove('hidden'); sc.button.classList.add('hidden');       // the form is always open on this card
    calCard.append(topic, sc.panel);

    const meet = by.google_meet;
    const meetCard = card('videocam', 'Google Meet', 'Study with a friend or mentor. A real Meet link needs a Google sign-in, which is coming later, so this is a demo.',
      meet ? meet.status : 'Coming Soon (OAuth/MCP)', false);
    meetCard.appendChild(el('p', 'text-[11px] font-semibold text-m3-amberText', 'Demo / Not Connected'));
    const mrow = el('div', 'flex flex-wrap gap-2');
    const mo = el('button', SECOND, 'Open calendar invite'); mo.type = 'button';
    const mc = el('button', SECOND, 'Copy session details'); mc.type = 'button';
    const mm = el('p', 'text-xs text-m3-muted'); mm.setAttribute('role', 'status'); mm.setAttribute('aria-live', 'polite');
    async function meetData() {
      const res = await execute('google_meet', 'create_meet_session', {
        title: `Study group: ${topic.value.trim() || 'my lesson'}`.slice(0, 120), start_iso: isoFromInput(defaultStart()) || new Date().toISOString(), duration_minutes: 30,
      });
      if (!res.ok) { mm.textContent = res.error || 'Could not prepare the session.'; return null; }
      return res.data;
    }
    mo.onclick = async () => {
      const d = await meetData(); if (!d) return;
      const o = openCalendar(d.calendar_url);
      if (o === 'opened') mm.textContent = `Opened. The invite says "${DEMO_NOTE}": add your own link there.`;
      else if (o === 'blocked') say(mm, 'Your browser blocked the new tab.', safeCalendarUrl(d.calendar_url));
      else mm.textContent = 'The link looked unsafe, so it was not opened.';
    };
    mc.onclick = async () => { const d = await meetData(); if (d) mm.textContent = (await copy(d.details_text)) ? 'Copied. No Meet link was created.' : 'Could not copy automatically. Select and copy the text yourself.'; };
    mrow.append(mo, mc); meetCard.append(mrow, mm);

    grid.append(calCard, meetCard);
    host.append(head, grid);
  }

  // The panel lives on /history; draw it each time that page opens.
  StepcheckRouter.onShow((path) => { if (path === '/history') renderPanel($('tools-panel')); });

  window.StepcheckTools = { loadTools, execute, scheduleControl, renderPanel, defaultStart, safeCalendarUrl };
})();
