/* Presentation layer: home preview, resume strip, lesson rail, celebration, takeaway, About page, seasonal wordmark. */
(function () {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // The four parts of every lesson (shared by the home preview, the lesson rail and the About page).
  const METHOD = [
    { key: 'concept', icon: 'lightbulb', tint: 'bg-m3-blueSoft text-m3-blue', title: 'Concept card', short: 'One idea, one icon', long: 'A short, scannable card explains one idea with an icon to anchor it. No walls of text.' },
    { key: 'diagram', icon: 'account_tree', tint: 'bg-m3-greenSoft text-m3-green', title: 'Visual breakdown', short: 'See how the pieces connect', long: 'A flow diagram shows how the steps connect. Steps you have not reached yet stay in the fog.' },
    { key: 'check', icon: 'task_alt', tint: 'bg-m3-amberSoft text-m3-amberText', title: 'Spoiler-free check', short: 'Answer hidden until you try', long: 'You answer first. The explanation unlocks only after you commit, so you cannot skim your way to a pass.' },
    { key: 'takeaway', icon: 'rocket_launch', tint: 'bg-m3-redSoft text-m3-red', title: 'Real-world takeaway', short: 'One action you can use today', long: 'Each lesson ends with something to do, plus a shortcut to practise it in Prompt Lab.' },
  ];

  const ROADMAP = [
    { tag: 'Live now', tint: 'text-m3-green', items: ['Gemini-written lessons in 3 to 5 steps', 'Spoiler-free checks with hints and a final teach-back', 'Go Deeper links from Google Search', 'History, streaks and resume, saved on your device', 'Prompt Lab'] },
    { tag: 'Planned', tint: 'text-m3-blue', items: ['Optional sign-in to sync progress between devices', 'Spaced revisit: a quick re-check days later', 'More languages, starting with Hindi', 'A natural cloud voice, if it fits the budget'] },
    { tag: 'Exploring', tint: 'text-m3-amberText', items: ['A teacher view: a lesson plus a rubric from a topic', 'Share a teach-back card with a friend', 'Printable one-page summaries'] },
  ];

  function iconBadge(icon, tint, size = 'w-9 h-9') {
    const s = document.createElement('span');
    s.className = `${size} rounded-xl inline-flex items-center justify-center shrink-0 ${tint}`;
    s.innerHTML = `<span class="material-symbols-outlined text-[20px]" aria-hidden="true">${icon}</span>`;
    return s;
  }

  // ---------------- home preview ----------------
  let previewIdx = 0, previewTimer = null, previewTouched = false;

  function renderPreview() {
    const list = $('preview-steps');
    list.innerHTML = '';
    METHOD.forEach((m, i) => {
      const on = i === previewIdx;
      const li = document.createElement('li');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.setAttribute('aria-current', on ? 'step' : 'false');
      btn.className = `w-full text-left flex items-start gap-3 p-2.5 rounded-2xl border transition-all ${on ? 'border-m3-blue/40 bg-m3-blueSoft/40' : 'border-transparent hover:bg-m3-bg'}`;
      btn.appendChild(iconBadge(m.icon, m.tint));
      const txt = document.createElement('div');
      txt.className = 'min-w-0';
      const t = document.createElement('p'); t.className = 'text-sm font-bold text-m3-text'; t.textContent = `${i + 1}. ${m.title}`;
      const d = document.createElement('p'); d.className = 'text-xs text-m3-muted mt-0.5'; d.textContent = on ? m.long : m.short;
      txt.append(t, d);
      if (on && m.key === 'check') {
        const lock = document.createElement('span');
        lock.className = 'inline-flex items-center gap-1 mt-1.5 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-m3-bg border border-m3-border text-m3-muted';
        lock.innerHTML = '<span class="material-symbols-outlined text-[12px]" aria-hidden="true">lock</span><span>Explanation locked</span>';
        txt.appendChild(lock);
      }
      btn.appendChild(txt);
      btn.onclick = () => { previewTouched = true; previewIdx = i; renderPreview(); };
      li.appendChild(btn);
      list.appendChild(li);
    });
  }

  function startPreviewTimer() {
    stopPreviewTimer();
    if (reduceMotion) return;
    previewTimer = setInterval(() => {
      if (previewTouched || document.hidden || $('home-view').classList.contains('hidden')) return;
      previewIdx = (previewIdx + 1) % METHOD.length;
      renderPreview();
    }, 3800);
  }
  function stopPreviewTimer() { if (previewTimer) clearInterval(previewTimer); previewTimer = null; }

  // ---------------- continue strip ----------------
  function refreshContinue() {
    const s = window.StepcheckHistory && StepcheckHistory.latestIncomplete();
    const strip = $('continue-strip');
    strip.classList.toggle('hidden', !s);
    if (!s) return;
    $('continue-title').textContent = s.topic;
    $('continue-meta').textContent = `${s.passed}/${s.total} steps done${s.sample ? ' · sample lesson' : ''}`;
    $('continue-btn').onclick = () => StepcheckHistory.resume(s.id);
  }

  // ---------------- lesson rail, listen, takeaway ----------------
  function buildRail() {
    const rail = document.createElement('div');
    rail.id = 'lesson-rail';
    rail.className = 'bg-m3-surface border border-m3-border rounded-2xl p-2.5 shadow-m3-sm flex flex-wrap items-center gap-1.5';
    const mk = (i, m) => {
      const b = document.createElement('button');
      b.type = 'button'; b.dataset.part = m.key;
      b.className = 'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-[11px] font-semibold border border-m3-border text-m3-muted hover:text-m3-text hover:border-m3-blue transition-all';
      b.innerHTML = `<span class="material-symbols-outlined text-[15px]" aria-hidden="true">${m.icon}</span><span></span>`;
      b.lastChild.textContent = `${i + 1} ${m.title.split(' ')[0]}`;
      b.title = m.long;
      return b;
    };
    METHOD.forEach((m, i) => rail.appendChild(mk(i, m)));
    rail.querySelector('[data-part="concept"]').onclick = () => { setCanvasView('lesson'); if (state.summaryOpen) goToStep(Math.min(state.currentNodeIdx, state.analysis.steps.length - 1)); };
    rail.querySelector('[data-part="diagram"]').onclick = () => setCanvasView('mermaid');
    rail.querySelector('[data-part="check"]').onclick = () => {
      if (!state.analysis) return;
      setCanvasView('lesson');
      const i = Math.min(state.currentNodeIdx, state.analysis.steps.length - 1);
      if (state.summaryOpen || state.viewIdx !== i) goToStep(i);
      openTry(i);
    };
    rail.querySelector('[data-part="takeaway"]').onclick = () => { openSummary(); const c = $('takeaway-card'); if (!c.classList.contains('hidden')) c.scrollIntoView({ behavior: 'smooth', block: 'center' }); };
    const spacer = document.createElement('span'); spacer.className = 'flex-1';
    const listen = StepcheckTTS.listenButton(() => {
      const st = state.analysis && state.analysis.steps[Math.min(state.viewIdx || 0, state.analysis.steps.length - 1)];
      return st ? `Step ${st.id}. ${st.title}. ${st.concept || st.summary}. ${st.analogy || ''}` : '';
    }, 'Listen');
    listen.title = 'Hear the current step read aloud';
    rail.append(spacer, listen);
    $('main-stage-card').parentNode.insertBefore(rail, $('main-stage-card'));
  }

  function updateRail() {
    const rail = $('lesson-rail');
    if (!rail || !state.analysis) return;
    const done = state.completedNodes.length && state.completedNodes.every(Boolean);
    const view = state.canvasView;
    rail.querySelectorAll('button[data-part]').forEach((b) => {
      const k = b.dataset.part;
      const active = (k === 'concept' && view === 'lesson' && !state.summaryOpen) || (k === 'diagram' && view === 'mermaid') || (k === 'check' && !done && view === 'lesson') || (k === 'takeaway' && state.summaryOpen);
      const locked = k === 'takeaway' && !done;
      b.disabled = locked;
      b.setAttribute('aria-disabled', String(locked));
      b.className = `inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-[11px] font-semibold border transition-all ${locked ? 'border-m3-border text-m3-muted/50 cursor-not-allowed' : active ? 'border-m3-blue bg-m3-blueSoft text-m3-blue' : 'border-m3-border text-m3-muted hover:text-m3-text hover:border-m3-blue'}`;
    });
  }

  function buildTakeaway() {
    const card = document.createElement('div');
    card.id = 'takeaway-card';
    card.className = 'hidden bg-m3-surface border border-m3-green/35 rounded-2xl shadow-m3-md p-5 space-y-3 fade-slide-in';
    $('teachback-card').parentNode.insertBefore(card, $('teachback-card').nextSibling);
  }

  function renderTakeaway() {
    const card = $('takeaway-card');
    const a = state.analysis;
    const done = a && state.completedNodes.length && state.completedNodes.every(Boolean) && state.summaryOpen;
    card.classList.toggle('hidden', !done);
    if (!done) { card.dataset.topic = ''; return; }
    if (card.dataset.topic === a.topic_title) return;           // already drawn for this lesson
    card.dataset.topic = a.topic_title;
    const act = a.steps.find((s) => s.tag === 'safe') || a.steps[a.steps.length - 1];
    card.innerHTML = '';
    const head = document.createElement('div');
    head.className = 'flex items-center gap-2.5';
    head.appendChild(iconBadge('rocket_launch', 'bg-m3-greenSoft text-m3-green'));
    const ht = document.createElement('div');
    ht.innerHTML = '<p class="text-[11px] font-bold uppercase tracking-wide text-m3-green">Real-world takeaway</p><h3 class="font-display text-base font-bold text-m3-text">Take it into real life</h3>';
    head.appendChild(ht);

    const next = document.createElement('div');
    next.className = 'p-3.5 rounded-xl bg-m3-greenSoft/60 border border-m3-green/25';
    const nl = document.createElement('p'); nl.className = 'text-[11px] font-bold uppercase text-m3-green'; nl.textContent = 'Your next step';
    const nt = document.createElement('p'); nt.className = 'text-sm font-semibold text-m3-text mt-0.5'; nt.textContent = act.title;
    const nb = document.createElement('p'); nb.className = 'text-xs text-m3-muted mt-1'; nb.textContent = act.goal || act.summary;
    next.append(nl, nt, nb);

    const recap = document.createElement('ol');
    recap.className = 'text-xs text-m3-muted space-y-1 list-decimal pl-5';
    a.steps.forEach((s) => { const li = document.createElement('li'); li.textContent = s.title; recap.appendChild(li); });

    const row = document.createElement('div');
    row.className = 'flex flex-wrap items-center gap-2 pt-1';
    const lab = document.createElement('button');
    lab.type = 'button';
    lab.className = 'px-4 py-2 rounded-full text-xs font-semibold text-white bg-m3-blue hover:bg-m3-blueHover';
    lab.textContent = 'Practise it in Prompt Lab';
    lab.onclick = () => { state.promptLab.idea = `Turn this into a short checklist I can use in real life: ${a.topic_title}`; openPromptLab(); };
    const deeper = document.createElement('button');
    deeper.type = 'button';
    deeper.className = 'px-4 py-2 rounded-full text-xs font-semibold bg-m3-surface border border-m3-border hover:border-m3-blue';
    deeper.textContent = 'Go deeper ↗';
    deeper.onclick = () => { setCanvasView('deeper'); window.scrollTo({ top: 0, behavior: 'smooth' }); };
    const listen = StepcheckTTS.listenButton(() => `${act.title}. ${act.goal || act.summary}`, 'Listen');
    const sched = StepcheckTools.scheduleControl(() => a.topic_title, { notes: () => `Next step: ${act.title}. ${act.goal || act.summary || ''}` });
    const conn = document.createElement('a');
    conn.href = '/history'; conn.dataset.nav = '/history';
    conn.className = 'text-xs text-m3-blue hover:underline px-1';
    conn.textContent = 'Connect tools';
    row.append(lab, sched.button, deeper, listen, conn);
    card.append(head, next, recap, row, sched.panel);
  }

  // ---------------- celebration ----------------
  let celebrateTimer = null;
  function celebrate(message, big) {
    let el = $('celebrate');
    if (!el) {
      el = document.createElement('div');
      el.id = 'celebrate';
      el.setAttribute('role', 'status');
      el.className = 'fixed top-[72px] left-1/2 -translate-x-1/2 z-40 pointer-events-none';
      document.body.appendChild(el);
    }
    const dots = ['#1A73E8', '#1E8E3E', '#F9AB00', '#D93025', '#1A73E8', '#F9AB00'].map((c, i) => `<circle cx="${8 + i * 9}" cy="${i % 2 ? 6 : 10}" r="2.4" fill="${c}" opacity=".85"${reduceMotion ? '' : ` class="sc-pop" style="animation-delay:${i * 60}ms"`}/>`).join('');
    el.innerHTML = `<div class="${big ? 'px-6 py-3' : 'px-4 py-2'} rounded-full bg-m3-surface border border-m3-green/40 shadow-m3-lg flex items-center gap-2.5 sc-rise">
      <span class="w-7 h-7 rounded-full bg-m3-green text-white inline-flex items-center justify-center"><svg viewBox="0 0 24 24" class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12 4.5 4.5L19 7"/></svg></span>
      <span class="text-sm font-bold text-m3-text"></span>
      <svg viewBox="0 0 62 16" class="w-14 h-4" aria-hidden="true">${dots}</svg></div>`;
    el.querySelector('span.text-sm').textContent = message;
    clearTimeout(celebrateTimer);
    celebrateTimer = setTimeout(() => { el.innerHTML = ''; }, big ? 2600 : 1700);
  }

  function injectStyle() {
    const st = document.createElement('style');
    st.textContent = '@keyframes sc-rise{from{opacity:0;transform:translateY(-8px) scale(.96)}to{opacity:1;transform:none}}@keyframes sc-pop{0%{transform:scale(0)}60%{transform:scale(1.5)}100%{transform:scale(1)}}.sc-rise{animation:sc-rise .22s cubic-bezier(.2,0,0,1)}.sc-pop{transform-box:fill-box;transform-origin:center;animation:sc-pop .5s ease-out both}@media (prefers-reduced-motion:reduce){.sc-rise{animation:none}}';
    document.head.appendChild(st);
  }

  // ---------------- About page ----------------
  function renderAbout() {
    const steps = $('about-steps');
    steps.innerHTML = '';
    METHOD.forEach((m, i) => {
      const c = document.createElement('div');
      c.className = 'bg-m3-surface border border-m3-border rounded-3xl p-5 shadow-m3-sm space-y-2';
      const top = document.createElement('div');
      top.className = 'flex items-center justify-between';
      top.appendChild(iconBadge(m.icon, m.tint, 'w-10 h-10'));
      const n = document.createElement('span'); n.className = 'font-mono text-xs font-bold text-m3-muted'; n.textContent = `0${i + 1}`;
      top.appendChild(n);
      const t = document.createElement('h3'); t.className = 'font-display text-sm font-bold text-m3-text'; t.textContent = m.title;
      const d = document.createElement('p'); d.className = 'text-xs text-m3-muted leading-relaxed'; d.textContent = m.long;
      c.append(top, t, d);
      steps.appendChild(c);
    });
    const road = $('about-roadmap');
    road.innerHTML = '';
    ROADMAP.forEach((col) => {
      const c = document.createElement('div');
      c.className = 'bg-m3-surface border border-m3-border rounded-3xl p-5 shadow-m3-sm space-y-2';
      const t = document.createElement('p'); t.className = `text-xs font-bold uppercase tracking-wide ${col.tint}`; t.textContent = col.tag;
      const ul = document.createElement('ul'); ul.className = 'text-xs text-m3-muted space-y-1.5 list-disc pl-4';
      col.items.forEach((it) => { const li = document.createElement('li'); li.textContent = it; ul.appendChild(li); });
      c.append(t, ul);
      road.appendChild(c);
    });
    if (!$('season-pref')) {
      const pref = document.createElement('label');
      pref.className = 'mt-10 inline-flex items-center gap-2 text-xs text-m3-muted cursor-pointer';
      pref.innerHTML = '<input type="checkbox" id="season-pref" class="accent-[#1a73e8]"><span>Show small seasonal decorations in the header</span>';
      $('about-view').appendChild(pref);
      $('season-pref').checked = !seasonOff();
      $('season-pref').onchange = (e) => { setSeasonOff(!e.target.checked); applySeason(); };
    }
  }

  function showAbout() {
    ['home-view', 'loading-skeleton', 'workspace-section', 'prompt-lab-view', 'english-coach-view', 'baby-speech-view', 'analyze-error-view', 'library-view', 'history-view']
      .forEach((id) => $(id)?.classList.add('hidden'));
    $('about-view').classList.remove('hidden');
    renderAbout();
  }

  // ---------------- seasonal wordmark ----------------
  // Add a window as [fromMonth, fromDay, toMonth, toDay] (1-based; may wrap the new year) and a small inline SVG.
  const SEASONS = [
    { name: 'Happy holidays', from: [12, 15], to: [1, 5], bg: 'bg-m3-blueSoft text-m3-blue',
      svg: '<svg viewBox="0 0 24 24" class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M12 2v20M4.2 7l15.6 10M19.8 7 4.2 17M9.5 3.5 12 6l2.5-2.5M9.5 20.5 12 18l2.5 2.5"/></svg>' },
  ];
  const seasonOff = () => { try { return localStorage.getItem('stepcheck_season_off') === '1'; } catch (_e) { return false; } };
  const setSeasonOff = (v) => { try { localStorage.setItem('stepcheck_season_off', v ? '1' : '0'); } catch (_e) { /* private mode */ } };
  function activeSeason(now = new Date()) {
    const md = (now.getMonth() + 1) * 100 + now.getDate();
    return SEASONS.find((s) => {
      const a = s.from[0] * 100 + s.from[1], b = s.to[0] * 100 + s.to[1];
      return a <= b ? md >= a && md <= b : md >= a || md <= b;
    }) || null;
  }
  function applySeason() {
    const slot = $('season-slot');
    const s = activeSeason();
    if (!s || seasonOff()) { slot.classList.add('hidden'); slot.classList.remove('inline-flex'); return; }
    slot.className = `inline-flex w-6 h-6 rounded-full items-center justify-center ${s.bg}`;
    slot.innerHTML = s.svg;
    slot.title = `${s.name}. Click to hide.`;
    slot.setAttribute('aria-label', `${s.name}. Hide decoration`);
    slot.onclick = () => { setSeasonOff(true); applySeason(); };
  }

  // ---------------- wiring ----------------
  function wrapAfter(name, after) {
    const fn = window[name];
    if (typeof fn !== 'function') return;
    window[name] = function (...args) {
      const r = fn.apply(this, args);
      const run = () => { try { after(...args); } catch (e) { StepcheckErrors.report(name, e); } };
      if (r && typeof r.then === 'function') return r.then((v) => { run(); return v; });
      run();
      return r;
    };
  }

  // ---------------- capacity notice ----------------
  // Cost protection can pause AI lessons for the day. Say so up front instead of failing on the first click.
  async function checkCapacity() {
    if (USE_MOCK_DATA) return;       // the offline demo never calls the server
    let available = true;
    try {
      const r = await fetch('/api/capacity');
      if (r.ok) available = (await r.json()).available !== false;
    } catch (_e) { /* offline: the normal error handling covers real calls */ }
    let box = $('capacity-notice');
    if (available) { if (box) box.classList.add('hidden'); return; }
    if (!box) {
      box = document.createElement('div');
      box.id = 'capacity-notice';
      box.setAttribute('role', 'status');
      box.className = 'w-full max-w-[1120px] mb-4 px-4 py-3 rounded-2xl bg-m3-amberSoft border border-m3-amber/40 text-xs text-m3-text flex flex-wrap items-center gap-3';
      box.innerHTML = '<span class="flex-1 min-w-[220px]"><strong class="text-m3-amberText">AI lessons are paused for now.</strong> Steplio has reached its daily limit, which keeps it free. It resets tomorrow. Sample lessons still work.</span>';
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'px-4 py-1.5 rounded-full bg-m3-blue text-white font-semibold';
      b.textContent = 'Try a sample lesson';
      b.onclick = () => { $('topic-input').value = $('topic-input').value.trim() || 'Spot an AI voice clone or UPI QR payment scam'; loadSampleBreakdown(); };
      box.appendChild(b);
      $('home-view').insertBefore(box, $('home-view').firstChild);
    }
    box.classList.remove('hidden');
  }

  function init() {
    injectStyle();
    checkCapacity();
    renderPreview();
    startPreviewTimer();
    $('preview-try').onclick = () => prefillChip('Spot an AI voice clone or UPI QR payment scam', 15, 'beginner');
    buildRail();
    buildTakeaway();
    applySeason();
    refreshContinue();

    document.addEventListener('stepcheck:history', refreshContinue);
    StepcheckRouter.register('/about', showAbout);
    StepcheckRouter.onShow(() => { refreshContinue(); updateRail(); });

    wrapAfter('renderMilestones', () => { updateRail(); renderTakeaway(); });
    wrapAfter('updateProgress', () => { updateRail(); renderTakeaway(); });
    wrapAfter('setCanvasView', updateRail);

    // Celebrate real progress only: a step that just became verified, or a correct quick-check answer.
    const before = { done: [] };
    const origCheck = window.handleCheckStep;
    window.handleCheckStep = async function (idx) {
      const was = state.completedNodes[idx];
      const r = await origCheck.apply(this, arguments);
      if (!was && state.completedNodes[idx]) {
        const all = state.completedNodes.every(Boolean);
        celebrate(all ? 'Lesson complete!' : `Step ${idx + 1} verified`, all);
      }
      return r;
    };
    const origDrill = window.answerMicroDrill;
    window.answerMicroDrill = function (idx, optIdx) {
      const ok = state.analysis?.steps?.[idx]?.drill?.opts?.[optIdx]?.ok;
      const r = origDrill.apply(this, arguments);
      if (ok) celebrate('Correct!', false);
      return r;
    };
    void before;
  }

  init();
  window.StepcheckUI = { checkCapacity, celebrate, METHOD, activeSeason, refreshContinue };
})();
