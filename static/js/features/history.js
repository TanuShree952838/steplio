/* Learning history, resumable lessons and real daily streaks. Browser-only (localStorage); no accounts.
 * A "day" is a local calendar day. A lesson counts for the day it was completed (every step passed). */
(function () {
  'use strict';

  const KEY = 'stepcheck_history_v1';
  const MAX_SESSIONS = 100;
  const MAX_RESUMABLE = 10;
  const MAX_IMPORT_BYTES = 2 * 1024 * 1024;
  const IDLE_CAP_S = 300;           // time away from the lesson does not count as study time
  const $ = (id) => document.getElementById(id);

  let data = { v: 1, sessions: [] };
  let persistOk = true;
  let calMonth = new Date(); calMonth.setDate(1);

  // ---------------- local days ----------------
  const pad = (n) => String(n).padStart(2, '0');
  const dayKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const dayNum = (key) => { const [y, m, d] = key.split('-').map(Number); return Math.round(Date.UTC(y, m - 1, d) / 86400000); };

  function activeDays() {
    const set = new Set();
    data.sessions.forEach((s) => { if (s.completedAt) set.add(dayKey(new Date(s.completedAt))); });
    return set;
  }

  // Current streak counts back from today, or from yesterday if today has no lesson yet
  // (the streak is still alive until the day ends).
  function streaks(now = new Date()) {
    const days = [...activeDays()].map(dayNum).sort((a, b) => a - b);
    let longest = 0, run = 0;
    days.forEach((d, i) => { run = i > 0 && d === days[i - 1] + 1 ? run + 1 : 1; if (run > longest) longest = run; });
    const set = new Set(days);
    const today = dayNum(dayKey(now));
    let cur = 0;
    let d = set.has(today) ? today : set.has(today - 1) ? today - 1 : null;
    while (d !== null && set.has(d)) { cur++; d--; }
    return { current: cur, longest, doneToday: set.has(today), totalDays: days.length };
  }

  // ---------------- storage ----------------
  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      const clean = sanitizeAll(parsed);
      if (clean) data = clean;
    } catch (_e) { persistOk = false; }
  }

  function persist() {
    const trim = () => {
      data.sessions.sort((a, b) => b.updatedAt - a.updatedAt);
      if (data.sessions.length > MAX_SESSIONS) data.sessions.length = MAX_SESSIONS;
      let resumable = 0;
      data.sessions.forEach((s) => {
        if (s.resume) { resumable++; if (resumable > MAX_RESUMABLE || s.completedAt) delete s.resume; }
      });
    };
    trim();
    for (let attempt = 0; attempt < 3; attempt++) {
      try { localStorage.setItem(KEY, JSON.stringify(data)); persistOk = true; return; }
      catch (_e) {
        persistOk = false;
        const withResume = data.sessions.filter((s) => s.resume);
        if (withResume.length) delete withResume[withResume.length - 1].resume;   // make room, oldest snapshot first
        else if (data.sessions.length > 5) data.sessions.length = Math.floor(data.sessions.length / 2);
        else break;
      }
    }
  }

  // ---------------- validation (also used for imports, which are untrusted) ----------------
  const str = (v, max) => (typeof v === 'string' ? v.replace(/[<>\u0000-\u001f]/g, ' ').trim().slice(0, max) : '');
  const num = (v, lo, hi, dflt) => (Number.isFinite(v) && v >= lo && v <= hi ? v : dflt);
  const MASTERY = ['in_progress', 'shaky', 'solid', 'mastered'];
  const FLOW_ICON_NAMES = Object.keys(typeof FLOW_EMOJI !== 'undefined' ? FLOW_EMOJI : {});

  function cleanStep(s) {
    return {
      id: 0, tag: ['trick', 'flag', 'safe', 'concept'].includes(s && s.tag) ? s.tag : 'concept',
      icon: ['scammer', 'siren', 'shield', 'lightbulb', 'magnifier', 'rocket'].includes(s && s.icon) ? s.icon : 'lightbulb',
      title: str(s && s.title, 140), summary: str(s && s.summary, 600), goal: str(s && s.goal, 300), hint: str(s && s.hint, 300),
      mode: s && s.mode === 'scenario_star' ? 'scenario_star' : 'teach_first',
      mini_article: cleanArticle(s && s.mini_article), situation: cleanSituation(s && s.situation),
      theory_vs_practice: cleanTheory(s && s.theory_vs_practice), check: cleanCheck(s && s.check),
      concept: str(s && s.concept, 700), analogy: str(s && s.analogy, 320), key_point: str(s && s.key_point, 200), explain: str(s && s.explain, 640),
      hints: Array.isArray(s && s.hints) ? s.hints.slice(0, 3).map((h) => str(h, 320)).filter(Boolean) : [],
      visual_flow: Array.isArray(s && s.visual_flow)
        ? s.visual_flow.slice(0, 4).map((f) => ({ icon: FLOW_ICON_NAMES.includes(f && f.icon) ? f.icon : 'bulb', label: str(f && f.label, 40), kind: ['start', 'step', 'warn', 'bad', 'good'].includes(f && f.kind) ? f.kind : 'step' })).filter((f) => f.label)
        : [],
      keywords: Array.isArray(s && s.keywords) ? s.keywords.slice(0, 12).map((k) => str(k, 30)).filter(Boolean) : [],
      node_ids: [],
      drill: s && s.drill && Array.isArray(s.drill.opts)
        ? { q: str(s.drill.q, 300), exp: str(s.drill.exp, 300), opts: s.drill.opts.slice(0, 4).map((o) => ({ l: str(o && o.l, 160), ok: Boolean(o && o.ok) })) }
        : { q: '', opts: [], exp: '' },
    };
  }

  function cleanArticle(a) {
    if (!a || typeof a !== 'object') return null;
    const paragraphs = Array.isArray(a.paragraphs) ? a.paragraphs.slice(0, 3).map((p) => str(p, 700)).filter(Boolean) : [];
    if (!paragraphs.length) return null;
    return { headline: str(a.headline, 120), paragraphs, bullets: Array.isArray(a.bullets) ? a.bullets.slice(0, 4).map((b) => str(b, 160)).filter(Boolean) : [] };
  }
  function cleanSituation(x) {
    if (!x || typeof x !== 'object' || !Array.isArray(x.options)) return null;
    const options = x.options.slice(0, 4).map((o) => ({ text: str(o && o.text, 200), ok: Boolean(o && o.ok), why: str(o && o.why, 360) })).filter((o) => o.text);
    const ctx = str(x.context, 420);
    return ctx && options.length >= 2 && options.some((o) => o.ok) && options.some((o) => !o.ok) ? { context: ctx, dilemma: str(x.dilemma, 260), options } : null;
  }
  function cleanTheory(t) {
    if (!t || typeof t !== 'object') return null;
    const r = { rule_name: str(t.rule_name, 100), in_theory: str(t.in_theory, 400), in_practice: str(t.in_practice, 400) };
    return r.rule_name && r.in_theory && r.in_practice ? r : null;
  }
  function cleanCheck(c) {
    if (!c || typeof c !== 'object') return null;
    const rub = Array.isArray(c.options_or_rubric) ? c.options_or_rubric.slice(0, 4).map((o) => str(typeof o === 'string' ? o : o && o.text, 220)).filter(Boolean) : [];
    return { question: str(c.question, 360), options_or_rubric: rub, correct_explanation: str(c.correct_explanation, 520), common_mistake_explanation: str(c.common_mistake_explanation, 520) };
  }
  function cleanStory(frames) {
    if (!Array.isArray(frames) || frames.length !== 3) return [];
    const scenes = Object.keys(typeof STORY_SCENES !== 'undefined' ? STORY_SCENES : {});
    const out = frames.map((f) => ({ title: str(f && f.title, 60), metaphor: str(f && f.metaphor, 200), svg_scene: scenes.includes(f && f.svg_scene) ? f.svg_scene : 'idea', caption: str(f && f.caption, 180) }));
    return out.every((f) => f.metaphor) ? out : [];
  }
  function cleanPlan(p) {
    if (!p || typeof p !== 'object') return null;
    const steps = Array.isArray(p.steps) ? p.steps.slice(0, 6).map((x) => str(x, 180)).filter(Boolean) : [];
    const pitch = str(p.pitch_30s, 400);
    return steps.length >= 2 && pitch ? { steps, tradeoff: str(p.tradeoff, 380), pitch_30s: pitch } : null;
  }

  function cleanResume(r) {
    if (!r || !r.analysis || !Array.isArray(r.analysis.steps)) return undefined;
    const steps = r.analysis.steps.slice(0, 6).map(cleanStep).map((s, i) => Object.assign(s, { id: i + 1 }));
    if (steps.length < 3 || steps.some((s) => !s.title)) return undefined;
    const n = steps.length;
    const arr = (v, mk) => Array.from({ length: n }, (_, i) => mk(Array.isArray(v) ? v[i] : undefined));
    return {
      analysis: {
        topic_title: str(r.analysis.topic_title, 140) || 'Lesson', clarity_check: null, steps,
        teach_back_prompt: str(r.analysis.teach_back_prompt, 300), teach_back_keywords: [],
        mermaid_code: null,                      // never restore diagram source from storage
        story_frames: cleanStory(r.analysis.story_frames), ai_plan: cleanPlan(r.analysis.ai_plan),
      },
      completedNodes: arr(r.completedNodes, Boolean), attempts: arr(r.attempts, (v) => str(v, 2000)),
      hintsShown: arr(r.hintsShown, (v) => str(v, 400)), failCounts: arr(r.failCounts, (v) => num(v, 0, 99, 0)),
      usedHintOrRetry: arr(r.usedHintOrRetry, Boolean), currentNodeIdx: num(r.currentNodeIdx, 0, n - 1, 0),
      hintLevel: arr(r.hintLevel, (v) => num(v, 0, 3, 0)), tryOpen: arr(r.tryOpen, Boolean), revealed: arr(r.revealed, Boolean),
      teachBackDone: Boolean(r.teachBackDone), teachBackMastered: Boolean(r.teachBackMastered),
    };
  }

  function cleanSession(s) {
    if (!s || typeof s !== 'object') return null;
    const id = str(s.id, 40).replace(/[^A-Za-z0-9_-]/g, '');
    const now = Date.now();
    const started = num(s.startedAt, 946684800000, now + 86400000, null);
    if (!id || started === null) return null;
    const total = num(s.total, 0, 6, 0);
    const out = {
      id, kind: ['lesson', 'english'].includes(s.kind) ? s.kind : 'lesson', topic: str(s.topic, 140) || 'Lesson',
      startedAt: started, updatedAt: num(s.updatedAt, started, now + 86400000, started),
      completedAt: s.completedAt == null ? null : num(s.completedAt, started, now + 86400000, null),
      minutes: num(s.minutes, 1, 120, 15), depth: ['beginner', 'task_ready', 'pro'].includes(s.depth) ? s.depth : 'beginner',
      durationSec: num(s.durationSec, 0, 86400, 0), sample: Boolean(s.sample), total, passed: num(s.passed, 0, total, 0),
      hintsUsed: num(s.hintsUsed, 0, 99, 0), mastery: MASTERY.includes(s.mastery) ? s.mastery : 'in_progress',
      confidence: ['high', 'medium', 'low'].includes(s.confidence) ? s.confidence : null,
      score: s.score == null ? null : num(s.score, 1, 5, null),
    };
    const resume = out.completedAt ? undefined : cleanResume(s.resume);
    if (resume) out.resume = resume;
    return out;
  }

  function sanitizeAll(obj) {
    if (!obj || typeof obj !== 'object' || obj.v !== 1 || !Array.isArray(obj.sessions)) return null;
    const seen = new Set();
    const sessions = [];
    obj.sessions.slice(0, 500).forEach((s) => { const c = cleanSession(s); if (c && !seen.has(c.id)) { seen.add(c.id); sessions.push(c); } });
    return { v: 1, sessions };
  }

  // ---------------- recording ----------------
  const uid = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  const find = (id) => data.sessions.find((s) => s.id === id);

  function snapshot() {
    return {
      analysis: state.analysis, completedNodes: state.completedNodes.slice(), attempts: state.attempts.slice(), hintsShown: state.hintsShown.slice(),
      failCounts: state.failCounts.slice(), usedHintOrRetry: state.usedHintOrRetry.slice(), currentNodeIdx: state.currentNodeIdx,
      hintLevel: state.hintLevel.slice(), tryOpen: state.tryOpen.slice(), revealed: state.revealed.slice(),
      teachBackDone: state.teachBackDone, teachBackMastered: state.teachBackMastered,
    };
  }

  function begin() {
    if (!state.analysis) return;
    const now = Date.now();
    const s = {
      id: uid(), kind: 'lesson', topic: str(state.analysis.topic_title, 140) || 'Lesson', startedAt: now, updatedAt: now, completedAt: null,
      minutes: state.durationMinutes, depth: state.depthLevel, durationSec: 0, sample: Boolean(state.isSample),
      total: state.analysis.steps.length, passed: 0, hintsUsed: 0, mastery: 'in_progress', confidence: null, score: null,
    };
    state.sessionId = s.id;
    data.sessions.unshift(s);
    save();
  }

  function save() {
    if (!state.analysis || !state.sessionId) { refreshPill(); return; }
    const s = find(state.sessionId);
    if (!s) { refreshPill(); return; }
    const now = Date.now();
    s.durationSec = Math.min(86400, s.durationSec + Math.min(IDLE_CAP_S, Math.max(0, (now - s.updatedAt) / 1000)));
    s.updatedAt = now;
    const n = state.analysis.steps.length;
    s.passed = state.completedNodes.filter(Boolean).length;
    s.hintsUsed = state.hintsShown.filter(Boolean).length;
    const clean = state.completedNodes.filter((ok, i) => ok && !state.usedHintOrRetry[i]).length;
    const done = s.passed === n;
    s.confidence = done ? (clean / n >= 0.75 ? 'high' : clean / n >= 0.4 ? 'medium' : 'low') : null;
    s.mastery = !done ? 'in_progress' : state.teachBackMastered ? 'mastered' : clean / n >= 0.6 ? 'solid' : 'shaky';
    s.score = state.teachBackMastered ? state.teachBackScore : null;
    if (done && !s.completedAt) s.completedAt = now;      // the day it first became complete is the day that counts
    if (s.completedAt) delete s.resume; else s.resume = snapshot();
    persist();
    refreshPill();
  }

  function recordPractice(kind, topic) {
    const now = Date.now();
    data.sessions.unshift({ id: uid(), kind, topic: str(topic, 140), startedAt: now, updatedAt: now, completedAt: now, minutes: 5, depth: 'beginner',
      durationSec: 0, sample: false, total: 0, passed: 0, hintsUsed: 0, mastery: 'solid', confidence: null, score: null });
    persist();
    refreshPill();
  }

  async function resume(id) {
    const s = find(id);
    const r = s && s.resume && cleanResume(s.resume);
    if (!r) { say('That lesson cannot be resumed.'); return; }
    StepcheckRouter.navigate('/');
    state.analysis = r.analysis; state.isSample = s.sample; state.sessionId = s.id;
    state.durationMinutes = s.minutes; state.depthLevel = s.depth;
    ['completedNodes', 'attempts', 'hintsShown', 'failCounts', 'usedHintOrRetry', 'currentNodeIdx', 'teachBackDone', 'teachBackMastered'].forEach((k) => { state[k] = r[k]; });
    state.stepFeedback = Array(r.analysis.steps.length).fill(null);
    state.microDrillVisible = Array(r.analysis.steps.length).fill(false);
    state.clarityDismissed = true; state.canvasView = 'lesson'; state.showMermaidRaw = false;
    initLessonUi(r.analysis.steps.length, { hintLevel: r.hintLevel, tryOpen: r.tryOpen, revealed: r.revealed, viewIdx: r.currentNodeIdx });
    setDuration(s.minutes); setDepth(s.depth);
    resetResources();
    await renderWorkspace();
    $('sample-banner').classList.toggle('hidden', !s.sample);
    s.updatedAt = Date.now();                       // time away is not study time
  }

  const incomplete = () => data.sessions.filter((s) => !s.completedAt && s.kind === 'lesson').sort((a, b) => b.updatedAt - a.updatedAt);
  const latestIncomplete = () => incomplete().find((s) => s.resume) || null;

  // ---------------- UI ----------------
  function say(msg) { const el = $('hist-msg'); if (el) el.textContent = msg; }
  function refreshPill() {
    const el = $('streak-count');
    if (el) el.textContent = String(streaks().current);
    document.dispatchEvent(new Event('stepcheck:history'));
  }

  const MASTERY_UI = {
    mastered: ['Mastered', 'bg-m3-greenSoft text-m3-green'], solid: ['Solid', 'bg-m3-blueSoft text-m3-blue'],
    shaky: ['Needs review', 'bg-m3-amberSoft text-m3-amberText'], in_progress: ['In progress', 'bg-m3-bg text-m3-muted border border-m3-border'],
  };
  const CONF_UI = { high: 'High confidence', medium: 'Medium confidence', low: 'Low confidence' };

  function fmtDate(ms) { return new Date(ms).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }); }
  function fmtDur(sec) { return sec < 60 ? '<1 min' : `${Math.round(sec / 60)} min`; }

  function stat(label, value, sub, tint) {
    const d = document.createElement('div');
    d.className = 'bg-m3-surface border border-m3-border rounded-3xl p-4 shadow-m3-sm';
    d.innerHTML = `<p class="text-[11px] font-semibold uppercase tracking-wide text-m3-muted"></p><p class="font-display text-3xl font-bold mt-1 ${tint}"></p><p class="text-[11px] text-m3-muted mt-0.5"></p>`;
    d.children[0].textContent = label; d.children[1].textContent = value; d.children[2].textContent = sub;
    return d;
  }

  function weekStrip() {
    const wrap = document.createElement('div');
    wrap.className = 'col-span-2 lg:col-span-4 bg-m3-surface border border-m3-border rounded-3xl p-4 shadow-m3-sm flex items-center justify-between gap-2';
    const days = activeDays();
    const today = new Date();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
      const on = days.has(dayKey(d));
      const cell = document.createElement('div');
      cell.className = 'flex-1 text-center';
      cell.innerHTML = `<div class="text-[10px] text-m3-muted"></div><div class="mx-auto mt-1 w-8 h-8 rounded-full inline-flex items-center justify-center text-xs font-bold ${on ? 'bg-m3-green text-white' : 'bg-m3-bg text-m3-muted border border-m3-border'}"></div>`;
      cell.children[0].textContent = i === 0 ? 'Today' : d.toLocaleDateString(undefined, { weekday: 'short' });
      cell.children[1].textContent = on ? '✓' : String(d.getDate());
      cell.setAttribute('aria-label', `${d.toDateString()}: ${on ? 'lesson completed' : 'no lesson'}`);
      wrap.appendChild(cell);
    }
    return wrap;
  }

  function renderStats() {
    const st = streaks();
    const host = $('hist-stats');
    host.innerHTML = '';
    const lessons = data.sessions.filter((s) => s.completedAt).length;
    host.append(
      stat('Current streak', String(st.current), st.doneToday ? 'days, done for today' : st.current ? 'days, finish a lesson today to keep it' : 'days. Finish a lesson to start', 'text-m3-amberText'),
      stat('Longest streak', String(st.longest), 'days', 'text-m3-blue'),
      stat('Active days', String(st.totalDays), 'days with a completed lesson', 'text-m3-green'),
      stat('Completed', String(lessons), lessons === 1 ? 'lesson or practice' : 'lessons and practice', 'text-m3-text'),
      weekStrip(),
    );
  }

  function renderCalendar() {
    const days = activeDays();
    const y = calMonth.getFullYear(), m = calMonth.getMonth();
    $('cal-title').textContent = calMonth.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
    const grid = $('cal-grid');
    grid.innerHTML = '';
    ['M', 'T', 'W', 'T', 'F', 'S', 'S'].forEach((l) => { const c = document.createElement('div'); c.className = 'text-m3-muted font-semibold py-1'; c.textContent = l; grid.appendChild(c); });
    const offset = (new Date(y, m, 1).getDay() + 6) % 7;     // Monday first
    for (let i = 0; i < offset; i++) grid.appendChild(document.createElement('div'));
    const last = new Date(y, m + 1, 0).getDate();
    const todayKey = dayKey(new Date());
    for (let d = 1; d <= last; d++) {
      const key = `${y}-${pad(m + 1)}-${pad(d)}`;
      const on = days.has(key);
      const c = document.createElement('div');
      c.className = `aspect-square rounded-full inline-flex items-center justify-center text-xs ${on ? 'bg-m3-green text-white font-bold' : 'text-m3-text'} ${key === todayKey ? 'ring-2 ring-m3-blue' : ''}`;
      c.textContent = String(d);
      c.setAttribute('aria-label', `${key}${on ? ', lesson completed' : ''}`);
      grid.appendChild(c);
    }
  }

  function row(s) {
    const r = document.createElement('div');
    r.className = 'flex flex-wrap items-center gap-x-3 gap-y-1.5 p-3 rounded-2xl border border-m3-border bg-m3-bg/50';
    const [label, cls] = MASTERY_UI[s.mastery] || MASTERY_UI.in_progress;
    const main = document.createElement('div');
    main.className = 'flex-1 min-w-[200px]';
    const t = document.createElement('p'); t.className = 'text-sm font-semibold text-m3-text'; t.textContent = s.topic;
    const meta = document.createElement('p'); meta.className = 'text-[11px] text-m3-muted mt-0.5';
    const bits = [fmtDate(s.completedAt || s.updatedAt)];
    if (s.total) bits.push(`${s.passed}/${s.total} steps`);
    if (s.durationSec) bits.push(fmtDur(s.durationSec));
    if (s.hintsUsed) bits.push(`${s.hintsUsed} hint${s.hintsUsed > 1 ? 's' : ''}`);
    if (s.confidence) bits.push(CONF_UI[s.confidence]);
    if (s.sample) bits.push('sample lesson');
    meta.textContent = bits.join(' · ');
    main.append(t, meta);
    const tag = document.createElement('span'); tag.className = `px-2 py-0.5 rounded-full text-[10px] font-bold ${cls}`; tag.textContent = label;
    r.append(main, tag);
    if (!s.completedAt && s.resume) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'px-3 py-1.5 rounded-full text-xs font-semibold text-white bg-m3-blue hover:bg-m3-blueHover'; b.textContent = 'Resume';
      b.onclick = () => resume(s.id); r.appendChild(b);
    }
    const del = document.createElement('button'); del.type = 'button'; del.className = 'px-2 py-1 rounded-full text-[11px] text-m3-muted hover:text-m3-red'; del.textContent = 'Delete';
    del.onclick = () => { data.sessions = data.sessions.filter((x) => x.id !== s.id); if (state.sessionId === s.id) state.sessionId = null; persist(); renderPage(); };
    r.appendChild(del);
    return r;
  }

  function list(host, items, empty) {
    host.innerHTML = '';
    if (!items.length) { const p = document.createElement('p'); p.className = 'text-xs text-m3-muted'; p.textContent = empty; host.appendChild(p); return; }
    items.forEach((s) => host.appendChild(row(s)));
  }

  function renderPage() {
    const warn = $('hist-storage-warning');
    warn.textContent = persistOk ? '' : 'This browser is blocking or has run out of storage, so progress may not be saved. Export your data to keep it.';
    warn.classList.toggle('hidden', persistOk);
    renderStats(); renderCalendar();
    list($('hist-inprogress'), incomplete().slice(0, 10), 'Nothing in progress. Start a lesson from Learn & Check.');
    list($('hist-done'), data.sessions.filter((s) => s.completedAt).sort((a, b) => b.completedAt - a.completedAt).slice(0, 50), 'No completed lessons yet. Finish all the steps of one and it shows up here.');
  }

  function show() {
    ['home-view', 'loading-skeleton', 'workspace-section', 'prompt-lab-view', 'english-coach-view', 'baby-speech-view', 'analyze-error-view', 'library-view', 'about-view']
      .forEach((id) => $(id)?.classList.add('hidden'));
    $('history-view').classList.remove('hidden');
    calMonth = new Date(); calMonth.setDate(1);
    say('');
    renderPage();
  }

  // ---------------- export / import ----------------
  function exportJson() {
    const payload = JSON.stringify({ app: 'steplio', v: 1, exportedAt: new Date().toISOString(), sessions: data.sessions }, null, 2);
    const url = URL.createObjectURL(new Blob([payload], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url; a.download = `steplio-history-${dayKey(new Date())}.json`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    say(`Exported ${data.sessions.length} item${data.sessions.length === 1 ? '' : 's'}.`);
  }

  function importObject(obj) {
    const clean = sanitizeAll(obj);
    if (!clean) throw new Error('This is not a Steplio history file.');
    let added = 0, updated = 0;
    clean.sessions.forEach((inc) => {
      const cur = find(inc.id);
      if (!cur) { data.sessions.push(inc); added++; }
      else if (inc.updatedAt > cur.updatedAt) { Object.assign(cur, inc); if (!inc.resume) delete cur.resume; updated++; }
    });
    persist(); refreshPill();
    return { added, updated };
  }

  async function importFile(file) {
    if (!file) return;
    if (file.size > MAX_IMPORT_BYTES) { say('That file is too large to be a Steplio export.'); return; }
    try {
      const r = importObject(JSON.parse(await file.text()));
      say(`Imported ${r.added} new and updated ${r.updated}.`);
      renderPage();
    } catch (e) {
      say(e instanceof SyntaxError ? 'That file is not valid JSON.' : (e.message || 'Import failed.'));
    }
  }

  let clearArmed = false;
  function onClear() {
    const b = $('hist-clear');
    if (!clearArmed) { clearArmed = true; b.textContent = 'Click again to delete everything'; setTimeout(() => { clearArmed = false; b.textContent = 'Clear all history'; }, 4000); return; }
    clearArmed = false; b.textContent = 'Clear all history';
    data.sessions = []; state.sessionId = null; persist(); say('History cleared.'); renderPage();
  }

  // ---------------- wiring ----------------
  function wrap(name, after) {
    const fn = window[name];
    window[name] = async function (...args) { const r = await fn.apply(this, args); try { after(); } catch (_e) { /* history must never break a lesson */ } return r; };
  }

  load();
  wrap('applyAnalysis', begin);
  ['handleCheckStep', 'handleHint', 'handleTeachBack', 'answerMicroDrill', 'revealAnswer', 'completeLesson', 'openTry', 'chooseOption'].forEach((n) => wrap(n, save));
  document.addEventListener('visibilitychange', () => { if (document.hidden) try { save(); } catch (_e) { /* ignore */ } });
  $('hist-export').onclick = exportJson;
  $('hist-import-btn').onclick = () => $('hist-import-file').click();
  $('hist-import-file').onchange = (e) => { importFile(e.target.files[0]); e.target.value = ''; };
  $('hist-clear').onclick = onClear;
  $('cal-prev').onclick = () => { calMonth = new Date(calMonth.getFullYear(), calMonth.getMonth() - 1, 1); renderCalendar(); };
  $('cal-next').onclick = () => { calMonth = new Date(calMonth.getFullYear(), calMonth.getMonth() + 1, 1); renderCalendar(); };
  StepcheckRouter.register('/history', show);
  refreshPill();

  window.StepcheckHistory = { streaks, begin, save, recordPractice, resume, latestIncomplete, incomplete, importObject, sanitizeAll, dayKey, data: () => data, KEY };
})();
