/* The lesson stage. One step at a time, in three beats: Teach (plain words + a comparison), Show (a small animated
   picture), Try (a quick check, only after the learner says they are ready). Also the slim step rail, the three-tier
   hints, the "Continue" button and the end-of-lesson summary. No inline handlers: controls use data-action names that
   are registered in actions-registry.js. */

const LESSON_TAGS = {
  trick: { label: '🎭 Trick', pill: 'bg-m3-redSoft text-m3-red' },
  flag: { label: '🚩 Red Flag', pill: 'bg-m3-amberSoft text-m3-amberText' },
  safe: { label: '🛡️ Safe Action', pill: 'bg-m3-greenSoft text-m3-green' },
  concept: { label: '💡 Concept', pill: 'bg-m3-blueSoft text-m3-blue' },
};
const HINT_TIERS = [
  { name: 'Gentle nudge', icon: 'lightbulb' },
  { name: 'Worked clue', icon: 'tips_and_updates' },
  { name: 'Mini walkthrough', icon: 'route' },
];

// ---------------- state ----------------
function initLessonUi(n, from = {}) {
  const arr = (v, dflt) => Array.from({ length: n }, (_, i) => (Array.isArray(v) && v[i] !== undefined ? v[i] : dflt));
  state.hintLevel = arr(from.hintLevel, 0);
  state.tryOpen = arr(from.tryOpen, false);
  state.revealed = arr(from.revealed, false);
  state.flowSeen = Array(n).fill(false);
  state.burstSeen = Array(n).fill(false);
  state.triedOptions = Array.from({ length: n }, () => []);
  state.chosenOption = Array(n).fill(undefined);
  state.viewIdx = Math.min(Math.max(Number.isInteger(from.viewIdx) ? from.viewIdx : state.currentNodeIdx || 0, 0), n - 1);
  state.summaryOpen = false;
  state.railOpen = false;
  state.aiPlanOpen.lesson = false;
}

function lessonSteps() { return state.analysis?.steps || []; }
function lessonDone() { const c = state.completedNodes; return c.length > 0 && c.every(Boolean); }
function stepUnlocked(i) { return Boolean(state.completedNodes[i]) || i <= state.currentNodeIdx; }

// Three tiers, always. A step that came without them (an older saved lesson) gets sensible ones.
function stepHints(step) {
  const h = (step.hints || []).filter(Boolean);
  return [
    h[0] || step.hint || (step.analogy ? `Re-read the comparison: ${step.analogy}` : 'Re-read the explanation above. Which sentence helps with the goal?'),
    h[1] || (step.key_point ? `Clue: the key idea is "${step.key_point}". How does it help with the goal?` : 'Clue: split the goal into smaller parts and answer one part at a time.'),
    h[2] || stepExplain(step),
  ];
}
function stepExplain(step) { return step.explain || [step.concept, step.key_point].filter(Boolean).join(' ') || step.summary || step.goal; }

function lessonMastery() {
  const steps = lessonSteps();
  const clean = steps.filter((_, i) => state.completedNodes[i] && !state.usedHintOrRetry[i] && !state.revealed[i]).length;
  const r = steps.length ? clean / steps.length : 0;
  if (r >= 0.75) return { label: 'Strong mastery', icon: 'workspace_premium', cls: 'bg-m3-greenSoft text-m3-green border-m3-green/30' };
  if (r >= 0.4) return { label: 'Solid understanding', icon: 'verified', cls: 'bg-m3-blueSoft text-m3-blue border-m3-blue/30' };
  return { label: 'Good start: revisit the amber steps', icon: 'flag', cls: 'bg-m3-amberSoft text-m3-amberText border-m3-amber/40' };
}

// ---------------- small helpers ----------------
function paragraphs(text, perPara = 2) {
  const sentences = String(text || '').match(/[^.!?]+[.!?]+["')\]]*\s*|[^.!?]+$/g) || [];
  const out = [];
  for (let i = 0; i < sentences.length; i += perPara) out.push(sentences.slice(i, i + perPara).join('').trim());
  return out.filter(Boolean);
}
function syncStepUrl() {
  const ws = document.getElementById('workspace-section');
  if (!ws || ws.classList.contains('hidden')) return;           // only while a lesson is on screen
  try { history.replaceState(history.state, '', `${location.pathname}${location.search}${state.summaryOpen ? '#summary' : `#step-${state.viewIdx + 1}`}`); } catch (_e) { /* URL is a nicety */ }
}
function scrollToStage(focusHeading = true) {
  const el = document.getElementById('lesson-pane');
  const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (el) el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
  if (focusHeading) { const h = document.getElementById('step-heading') || document.getElementById('summary-heading'); if (h) h.focus({ preventScroll: true }); }
}

// ---------------- the step rail ----------------
function renderRail() {
  const host = document.getElementById('step-rail');
  const steps = lessonSteps();
  if (!host || !steps.length) return;
  const n = steps.length;
  const done = state.completedNodes.filter(Boolean).length;
  const pct = Math.round((done / n) * 100);
  const here = state.summaryOpen ? n : state.viewIdx + 1;
  const rows = steps.map((s, i) => {
    const open = stepUnlocked(i);
    const isView = !state.summaryOpen && i === state.viewIdx;
    const isDone = Boolean(state.completedNodes[i]);
    const badge = isDone
      ? `<span class="w-5 h-5 rounded-full inline-flex items-center justify-center shrink-0 ${state.revealed[i] || state.usedHintOrRetry[i] ? 'bg-m3-amberSoft text-m3-amberText' : 'bg-m3-greenSoft text-m3-green'}"><span class="material-symbols-outlined icon-filled text-[14px]">check_circle</span></span>`
      : open
        ? `<span class="w-5 h-5 rounded-full bg-m3-blue text-white font-mono text-[10px] font-bold inline-flex items-center justify-center shrink-0">${i + 1}</span>`
        : '<span class="w-5 h-5 rounded-full bg-m3-bg border border-m3-border text-m3-muted inline-flex items-center justify-center shrink-0"><span class="material-symbols-outlined text-[12px]">lock</span></span>';
    const cls = `w-full flex items-center gap-2 px-2 py-1.5 rounded-xl text-left text-xs transition-colors ${isView ? 'bg-m3-blueSoft border border-m3-blue/40 font-semibold text-m3-text' : open ? 'border border-transparent hover:bg-m3-bg text-m3-text' : 'border border-transparent text-m3-muted/60 cursor-not-allowed'}`;
    const attrs = open ? `data-action="goToStep" data-args="[${i}]"` : 'disabled aria-disabled="true"';
    return `<li><button type="button" ${attrs} ${isView ? 'aria-current="step"' : ''} class="${cls}" data-rail-step="${i}">${badge}<span class="line-clamp-2 leading-snug min-w-0">${escapeHtml(s.title)}</span></button></li>`;
  }).join('');
  const summaryOpenable = lessonDone();
  const summaryRow = `<li><button type="button" ${summaryOpenable ? 'data-action="openSummary"' : 'disabled aria-disabled="true"'} ${state.summaryOpen ? 'aria-current="step"' : ''} data-rail-step="summary" class="w-full flex items-center gap-2 px-2 py-1.5 rounded-xl text-left text-xs border ${state.summaryOpen ? 'bg-m3-blueSoft border-m3-blue/40 font-semibold' : summaryOpenable ? 'border-transparent hover:bg-m3-bg' : 'border-transparent text-m3-muted/60 cursor-not-allowed'}"><span class="w-5 h-5 rounded-full inline-flex items-center justify-center shrink-0 ${summaryOpenable ? 'bg-m3-amberSoft text-m3-amberText' : 'bg-m3-bg border border-m3-border text-m3-muted'}"><span class="material-symbols-outlined text-[13px]">${summaryOpenable ? 'emoji_events' : 'lock'}</span></span><span class="leading-snug">Summary</span></button></li>`;
  host.innerHTML = `
    <button type="button" data-action="toggleRail" aria-expanded="${state.railOpen}" class="lg:hidden w-full flex items-center justify-between gap-2 text-xs font-semibold text-m3-text">
      <span>Step ${Math.min(here, n)} of ${n} · ${pct}% done</span>
      <span class="material-symbols-outlined text-[18px] text-m3-muted">${state.railOpen ? 'expand_less' : 'expand_more'}</span>
    </button>
    <div class="hidden lg:block mb-2">
      <div class="flex items-center justify-between text-[11px] font-semibold text-m3-muted"><span>Progress</span><span class="font-mono text-m3-text">${pct}%</span></div>
      <div class="mt-1 h-1.5 rounded-full bg-m3-bg border border-m3-border overflow-hidden"><div class="h-full bg-m3-green rounded-full transition-all duration-500" style="width:${pct}%"></div></div>
    </div>
    <ol class="${state.railOpen ? 'block' : 'hidden'} lg:block mt-2 lg:mt-0 space-y-0.5">${rows}${summaryRow}</ol>`;
}

// ---------------- the stage ----------------
function flowBlock(step, idx) {
  const mode = storyModeFor(idx);
  const still = state.flowSeen[idx];
  state.flowSeen[idx] = true;
  const toggle = storyFrames().length
    ? `<div class="inline-flex items-center bg-m3-bg rounded-full border border-m3-border p-0.5" role="group" aria-label="Picture style">${[['story', 'auto_stories', 'Story mode'], ['diagram', 'account_tree', 'Diagram mode']].map(([m, ic, lab]) =>
      `<button type="button" data-action="setShowMode" data-args='["${m}"]' data-show-mode="${m}" aria-pressed="${mode === m}" class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] ${mode === m ? 'font-semibold bg-m3-purple text-white' : 'font-medium text-m3-muted hover:text-m3-text'}"><span class="material-symbols-outlined text-[14px]" aria-hidden="true">${ic}</span>${lab}</button>`).join('')}</div>`
    : '';
  if (mode === 'story') {
    return `<section aria-label="See it" class="space-y-2" data-show="story">
      <div class="flex flex-wrap items-center justify-between gap-2"><p class="text-[11px] font-bold uppercase tracking-wide text-m3-purple">Show · the idea as a tiny story</p>
        <div class="flex items-center gap-2">${toggle}<button type="button" data-action="replayFlow" data-args="[${idx}]" class="inline-flex items-center gap-1 text-[11px] font-semibold text-m3-muted hover:text-m3-blue"><span class="material-symbols-outlined text-[14px]" aria-hidden="true">replay</span>Replay</button></div></div>
      ${storyStripHtml(storyFrames(), still)}</section>`;
  }
  const svg = buildFlowSvg(step.visual_flow && step.visual_flow.length >= 2 ? step.visual_flow : defaultFlow(idx));
  return `<section aria-label="See it" class="space-y-2" data-show="diagram">
    <div class="flex flex-wrap items-center justify-between gap-2"><p class="text-[11px] font-bold uppercase tracking-wide text-m3-purple">Show · see how it works</p><div class="flex items-center gap-2">${toggle}
      <button type="button" data-action="replayFlow" data-args="[${idx}]" class="inline-flex items-center gap-1 text-[11px] font-semibold text-m3-muted hover:text-m3-blue"><span class="material-symbols-outlined text-[14px]" aria-hidden="true">replay</span>Replay</button></div></div>
    <div class="rounded-2xl border border-m3-border bg-gradient-to-br from-m3-blueSoft/50 via-m3-surface to-m3-greenSoft/40 p-4 sm:p-6 ${still ? 'still' : ''}" data-mode-pane="diagram">${svg}</div>
    <p class="text-[11px] text-m3-muted">Want the technical map of the whole topic? <button type="button" data-action="setCanvasView" data-args='["mermaid"]' class="font-semibold text-m3-blue hover:underline">Open the full flowchart</button></p></section>`;
}
// If a step arrives without a picture, show where it sits in the lesson.
function defaultFlow(idx) {
  const steps = lessonSteps();
  const pick = [steps[idx - 1], steps[idx], steps[idx + 1]].filter(Boolean);
  return pick.map((s, k) => ({ icon: ['bulb', 'search', 'check'][k] || 'bulb', label: s.title.split(/[:(]/)[0].trim().split(/\s+/).slice(0, 3).join(' '), kind: s === steps[idx] ? 'step' : k === 0 ? 'start' : 'good' }));
}

// ---------------- teaching content helpers ----------------
const MODE_INFO = {
  teach_first: { label: 'Teach → Show → Check', icon: 'menu_book', cls: 'bg-m3-blueSoft text-m3-blue' },
  scenario_star: { label: 'Situation → Rule → Practice', icon: 'theater_comedy', cls: 'bg-m3-purple/10 text-m3-purple' },
};
function stepMode(step) {
  const o = step.situation && step.situation.options;
  return step.mode === 'scenario_star' && o && o.length >= 2 ? 'scenario_star' : 'teach_first';
}
// Only **bold** and *italic* markers become tags, after everything else is escaped.
function richText(t) {
  return escapeHtml(t).replace(/\*\*(.+?)\*\*/g, '<strong class="font-semibold">$1</strong>').replace(/\*(.+?)\*/g, '<em>$1</em>');
}
function articleOf(step) {
  const a = step.mini_article;
  if (a && a.paragraphs && a.paragraphs.length) return a;
  return { headline: step.title, paragraphs: paragraphs(step.concept || step.summary), bullets: [] };   // older saved lessons
}
function theoryOf(step) {
  const t = step.theory_vs_practice;
  return t && t.rule_name && t.in_theory && t.in_practice ? t : null;
}
function checkOf(step) {
  const c = step.check || {};
  const rubric = (c.options_or_rubric || []).map((o) => (typeof o === 'string' ? o : o && o.text)).filter(Boolean);
  return { question: c.question || step.goal, rubric, correct: c.correct_explanation || stepExplain(step), mistake: c.common_mistake_explanation || '' };
}
// What the AI judge compares the learner's answer with (kept short; sent to /api/check-step).
function checkReference(step) {
  const c = checkOf(step);
  return [c.correct && `Model answer: ${c.correct}`, c.mistake && `Common mistake: ${c.mistake}`].filter(Boolean).join(' ').slice(0, 880);
}

function teachBlock(step) {
  const art = articleOf(step);
  const paras = art.paragraphs.map((p) => `<p class="text-[15px] sm:text-base leading-relaxed text-m3-text">${richText(p)}</p>`).join('');
  const bullets = art.bullets && art.bullets.length
    ? `<ul class="flex flex-wrap gap-2 pt-1">${art.bullets.map((b) => `<li class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-m3-bg border border-m3-border text-xs font-medium text-m3-text"><span class="material-symbols-outlined icon-filled text-m3-green text-[14px]" aria-hidden="true">check_circle</span>${richText(b)}</li>`).join('')}</ul>`
    : '';
  const analogy = step.analogy
    ? `<div class="flex items-start gap-3 p-4 rounded-2xl bg-m3-blueSoft/70 border border-m3-blue/20"><span class="material-symbols-outlined icon-filled text-m3-blue text-[22px] shrink-0">lightbulb</span><div><p class="text-[11px] font-bold uppercase tracking-wide text-m3-blue">Think of it like this</p><p class="text-sm sm:text-[15px] leading-relaxed text-m3-text mt-0.5">${escapeHtml(step.analogy)}</p></div></div>`
    : '';
  const key = step.key_point
    ? `<div class="flex items-center gap-3 px-4 py-3 rounded-2xl bg-m3-amberSoft border border-m3-amber/40"><span class="material-symbols-outlined icon-filled text-m3-amberText text-[20px] shrink-0">push_pin</span><p class="text-sm font-semibold text-m3-text"><span class="text-[11px] uppercase tracking-wide text-m3-amberText mr-1.5">Remember</span>${escapeHtml(step.key_point)}</p></div>`
    : '';
  return `<section aria-label="Learn" class="space-y-3"><p class="text-[11px] font-bold uppercase tracking-wide text-m3-blue">Teach · a short read</p>
    ${art.headline ? `<h3 class="font-display text-lg sm:text-xl font-bold text-m3-text tracking-tight" data-article-headline>${escapeHtml(art.headline)}</h3>` : ''}
    <div class="space-y-2.5 max-w-3xl" data-article>${paras}</div>${bullets}${analogy}${key}</section>`;
}

// The reveal: the rule, how textbooks name it, and how people say it on the job.
function theoryBlock(step) {
  const t = theoryOf(step);
  if (!t) return '';
  return `<section aria-label="Rule, theory and practice" class="space-y-2" data-theory>
    <p class="text-[11px] font-bold uppercase tracking-wide text-m3-purple">The rule · theory and practice</p>
    <div class="p-4 rounded-2xl bg-m3-purple/5 border border-m3-purple/25"><p class="text-[11px] font-bold uppercase tracking-wide text-m3-purple">Rule</p><p class="font-display text-base font-bold text-m3-text mt-0.5" data-rule-name>${escapeHtml(t.rule_name)}</p></div>
    <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
      <div class="p-3.5 rounded-2xl bg-m3-bg border border-m3-border"><p class="text-[11px] font-bold uppercase tracking-wide text-m3-muted">📘 In theory</p><p class="text-sm text-m3-text mt-1 leading-relaxed">${escapeHtml(t.in_theory)}</p></div>
      <div class="p-3.5 rounded-2xl bg-m3-bg border border-m3-border"><p class="text-[11px] font-bold uppercase tracking-wide text-m3-muted">🛠️ In practice</p><p class="text-sm text-m3-text mt-1 leading-relaxed">${escapeHtml(t.in_practice)}</p></div>
    </div></section>`;
}

function hintBlock(idx, step) {
  const lvl = state.hintLevel[idx] || 0;
  if (!lvl) return '';
  const hints = stepHints(step);
  const cards = hints.slice(0, lvl).map((h, i) => `<div class="p-3.5 rounded-xl bg-m3-amberSoft/80 border border-m3-amber/35 flex items-start gap-2.5 fade-slide-in" data-hint-tier="${i + 1}"><span class="material-symbols-outlined icon-filled text-m3-amberText text-[18px] shrink-0 mt-0.5">${HINT_TIERS[i].icon}</span><div><p class="text-[11px] font-bold uppercase tracking-wide text-m3-amberText">Hint ${i + 1} · ${HINT_TIERS[i].name}</p><p class="text-sm text-m3-text mt-0.5 leading-relaxed">${escapeHtml(h)}</p></div></div>`).join('');
  return `<div class="space-y-2" aria-live="polite">${cards}</div>`;
}

function successBlock(idx, step, extra = '') {
  const n = lessonSteps().length;
  const last = idx === n - 1;
  const fb = state.stepFeedback[idx];
  const next = lessonSteps()[idx + 1];
  const still = state.burstSeen[idx];
  state.burstSeen[idx] = true;
  const c = checkOf(step);
  const scenario = stepMode(step) === 'scenario_star';
  let lead, detail;
  if (state.revealed[idx]) {
    lead = 'Explanation unlocked';
    detail = `<div class="p-4 rounded-2xl bg-m3-bg border border-m3-border"><p class="text-[11px] font-bold uppercase tracking-wide text-m3-muted">The answer, and why</p><p class="text-sm text-m3-text mt-1 leading-relaxed" data-explanation>${escapeHtml(c.correct)}</p><p class="text-xs text-m3-muted mt-2">You skipped the check, so this step is marked for review. That is a normal way to learn.</p></div>`;
  } else {
    lead = last ? 'Final step complete' : `Step ${idx + 1} complete`;
    const got = step.key_point ? `<p class="text-sm font-semibold text-m3-text mt-1" data-got-right><span class="text-m3-green">✓ You got this idea right:</span> ${escapeHtml(step.key_point)}</p>` : '';
    const said = fb && fb.message ? `<p class="text-sm text-m3-text mt-1 leading-relaxed" data-feedback>${escapeHtml(fb.message)}</p>` : '';
    detail = `<div class="p-4 rounded-2xl bg-m3-greenSoft/60 border border-m3-green/25"><p class="text-[11px] font-bold uppercase tracking-wide text-m3-green">${scenario ? 'What happened, and why' : 'Why this is right'}</p>${got}${said}<p class="text-sm text-m3-text mt-1.5 leading-relaxed">${escapeHtml(c.correct)}</p></div>`;
  }
  const btn = last
    ? `<button type="button" id="step-continue-btn" data-action="completeLesson" class="inline-flex items-center gap-2 px-6 py-3 rounded-full text-sm font-bold text-white bg-m3-blue hover:bg-m3-blueHover shadow-m3-md">Complete Lesson &amp; View Summary 🎉</button>`
    : `<button type="button" id="step-continue-btn" data-action="continueStep" data-args="[${idx}]" class="inline-flex items-center gap-2 px-6 py-3 rounded-full text-sm font-bold text-white bg-m3-blue hover:bg-m3-blueHover shadow-m3-md">Continue to Step ${idx + 2}: ${escapeHtml(next ? next.title : '')} <span class="material-symbols-outlined text-[20px]">arrow_forward</span></button>`;
  return `<section id="step-success" aria-label="Step complete" class="space-y-3">
    <div class="flex flex-wrap items-center gap-4 p-4 sm:p-5 rounded-2xl bg-m3-greenSoft border border-m3-green/30 ${still ? 'still' : ''}">${successBurstSvg()}
      <div class="flex-1 min-w-[200px]"><span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-m3-green text-white text-[11px] font-bold">${state.revealed[idx] ? 'Read-through' : '✓ Correct'}</span><p class="font-display text-lg font-bold text-m3-green mt-1">${lead}</p></div></div>
    ${detail}${theoryBlock(step)}${extra}<div class="pt-1">${btn}</div></section>`;
}

// Amber (never red) feedback for a wrong or partial answer: what is wrong, the common mistake, the right mental model.
function wrongBox(idx, step) {
  const fb = state.stepFeedback[idx];
  if (!fb || fb.passed) return '';
  const lvl = state.hintLevel[idx] || 0;
  const c = checkOf(step);
  const head = fb.option ? 'Not quite: here is why' : 'Not quite yet';
  return `<div class="space-y-2" role="status" data-wrong-feedback>
    <div class="p-3.5 rounded-xl bg-m3-amberSoft border border-m3-amber/40 text-sm text-m3-text flex items-start gap-2.5"><span class="material-symbols-outlined icon-filled text-m3-amberText text-[18px] shrink-0 mt-0.5">tips_and_updates</span><div><p class="text-[11px] font-bold uppercase tracking-wide text-m3-amberText">${head}</p><p class="mt-0.5 leading-relaxed" data-feedback>${escapeHtml(fb.message)}</p>${lvl > 0 && lvl <= 3 && !fb.soft ? `<p class="text-xs font-semibold text-m3-amberText mt-1">Hint ${lvl} is open above.</p>` : ''}</div></div>
    ${!fb.soft && c.mistake ? `<div class="p-3.5 rounded-xl bg-m3-bg border border-m3-border text-sm text-m3-text" data-common-mistake><p class="text-[11px] font-bold uppercase tracking-wide text-m3-muted">Common mistake, and the right way to think</p><p class="mt-0.5 leading-relaxed">${escapeHtml(c.mistake)}</p></div>` : ''}</div>`;
}

function skipButton(idx, canReveal) {
  return `<button type="button" id="${canReveal ? 'reveal-btn' : 'skip-btn'}" data-action="revealAnswer" data-args="[${idx}]" class="px-4 py-2 rounded-full text-sm font-semibold border border-m3-border text-m3-text hover:border-m3-blue">${canReveal ? 'Show Answer &amp; Explain Why' : 'Skip check &amp; show explanation'}</button>`;
}

function tryBlock(idx, step) {
  const lvl = state.hintLevel[idx] || 0;
  const canReveal = (state.failCounts[idx] || 0) >= 2 || lvl >= 3;
  const c = checkOf(step);
  const drill = step.drill;
  const drillBox = state.microDrillVisible[idx] && drill && drill.opts && drill.opts.length
    ? `<div class="p-4 rounded-xl bg-m3-blueSoft/60 border border-m3-blue/25 space-y-2"><p class="text-[11px] font-bold uppercase text-m3-blue">⚡ 30-second quick check</p><p class="text-sm font-medium text-m3-text">${escapeHtml(drill.q)}</p><div class="space-y-1.5">${drill.opts.map((o, oi) => `<button type="button" data-action="answerMicroDrill" data-args="[${idx},${oi}]" class="w-full text-left px-3.5 py-2 rounded-lg text-sm bg-m3-surface border border-m3-border hover:border-m3-blue">${escapeHtml(o.l)}</button>`).join('')}</div><div id="drill-fb-${idx}" class="hidden text-sm"></div></div>`
    : '';
  const hintLabel = lvl === 0 ? 'Need a hint?' : lvl < 3 ? `Next hint (${lvl + 1} of 3)` : '';
  return `<section id="try-section" aria-label="Try it" class="space-y-3 pt-2 border-t border-m3-border">
    <p class="text-[11px] font-bold uppercase tracking-wide text-m3-green">Check · say it in your own words</p>
    <p class="text-base font-semibold text-m3-text max-w-3xl" data-check-question>${escapeHtml(c.question)}</p>
    <textarea id="attempt-input" rows="3" maxlength="1000" data-on-input="setAttempt" data-args="[${idx}]" placeholder="Say it in your own words. A short answer is fine." class="w-full max-w-3xl px-4 py-3 rounded-xl text-sm sm:text-[15px] bg-m3-bg border border-m3-border focus:outline-none focus:border-m3-blue focus:bg-m3-surface resize-none">${escapeHtml(state.attempts[idx] || '')}</textarea>
    ${hintBlock(idx, step)}${wrongBox(idx, step)}${drillBox}
    <div class="flex flex-wrap items-center gap-2">
      <button type="button" data-action="handleCheckStep" data-args="[${idx}]" class="px-5 py-2 rounded-full text-sm font-semibold bg-m3-blue text-white hover:bg-m3-blueHover">Check my answer</button>
      ${hintLabel ? `<button type="button" id="hint-btn" data-action="handleHint" data-args="[${idx}]" class="px-4 py-2 rounded-full text-sm font-medium bg-m3-bg border border-m3-border hover:bg-m3-amberSoft hover:text-m3-amberText">💡 ${hintLabel}</button>` : ''}
      ${step.drill && !state.microDrillVisible[idx] ? `<button type="button" data-action="showMicroDrill" data-args="[${idx}]" class="px-4 py-2 rounded-full text-sm font-medium bg-m3-blueSoft/70 text-m3-blue">⚡ Try a 30-second check</button>` : ''}
      ${skipButton(idx, canReveal)}
    </div></section>`;
}

// Mode B: the situation (Situation, Task, Action options) comes first; the rule is revealed after the choice.
function situationBlock(idx, step, done) {
  const sit = step.situation;
  const tried = state.triedOptions[idx] || [];
  const chosen = state.chosenOption[idx];
  const opts = sit.options.map((o, i) => {
    const wrong = tried.includes(i);
    const right = done && (chosen === i || (chosen === undefined && o.ok));
    const cls = right ? 'border-m3-green bg-m3-greenSoft text-m3-text' : wrong ? 'border-m3-amber/50 bg-m3-amberSoft/60 text-m3-muted' : 'border-m3-border bg-m3-surface hover:border-m3-blue';
    const icon = right ? '<span class="material-symbols-outlined icon-filled text-m3-green text-[20px]">check_circle</span>' : wrong ? '<span class="material-symbols-outlined text-m3-amberText text-[20px]">block</span>' : `<span class="w-5 h-5 rounded-full border border-m3-border text-[11px] font-bold inline-flex items-center justify-center text-m3-muted">${'ABCD'[i]}</span>`;
    return `<button type="button" id="option-${i}" data-option="${i}" data-action="chooseOption" data-args="[${idx},${i}]" ${done || wrong ? 'disabled aria-disabled="true"' : ''} class="w-full flex items-start gap-3 text-left px-4 py-3 rounded-2xl border text-sm sm:text-[15px] ${cls}">${icon}<span class="flex-1 leading-snug">${escapeHtml(o.text)}</span></button>`;
  }).join('');
  return `<section id="situation" aria-label="Situation" class="space-y-3" data-situation>
    <p class="text-[11px] font-bold uppercase tracking-wide text-m3-purple">Situation · what would you do?</p>
    <div class="p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-m3-purple/5 to-m3-blueSoft/40 border border-m3-purple/20 space-y-3">
      <div><p class="text-[11px] font-bold uppercase tracking-wide text-m3-muted">Situation</p><p class="text-[15px] sm:text-base text-m3-text leading-relaxed mt-0.5">${richText(sit.context)}</p></div>
      <div><p class="text-[11px] font-bold uppercase tracking-wide text-m3-muted">Task</p><p class="text-base font-semibold text-m3-text mt-0.5">${escapeHtml(sit.dilemma || 'What do you do?')}</p></div>
      <div><p class="text-[11px] font-bold uppercase tracking-wide text-m3-muted mb-1.5">Action options</p><div class="space-y-2" role="group" aria-label="Choose an action">${opts}</div></div>
    </div></section>`;
}

function scenarioBody(idx, step, done) {
  const lvl = state.hintLevel[idx] || 0;
  const canReveal = (state.failCounts[idx] || 0) >= 2 || lvl >= 3;
  if (done) {
    const extra = `<div class="space-y-6 pt-2">${teachBlock(step)}${flowBlock(step, idx)}</div>`;
    return `${situationBlock(idx, step, true)}${successBlock(idx, step, extra)}`;
  }
  const hintLabel = lvl === 0 ? 'Need a hint?' : lvl < 3 ? `Next hint (${lvl + 1} of 3)` : '';
  const typed = state.tryOpen[idx]
    ? `<div id="try-section" class="space-y-2 pt-1"><p class="text-sm font-semibold text-m3-text">Or explain, in your own words, what you would do and why:</p>
        <textarea id="attempt-input" rows="3" maxlength="1000" data-on-input="setAttempt" data-args="[${idx}]" placeholder="What would you do, and why?" class="w-full max-w-3xl px-4 py-3 rounded-xl text-sm sm:text-[15px] bg-m3-bg border border-m3-border focus:outline-none focus:border-m3-blue focus:bg-m3-surface resize-none">${escapeHtml(state.attempts[idx] || '')}</textarea>
        <button type="button" data-action="handleCheckStep" data-args="[${idx}]" class="px-5 py-2 rounded-full text-sm font-semibold bg-m3-blue text-white hover:bg-m3-blueHover">Check my answer</button></div>`
    : '';
  return `${situationBlock(idx, step, false)}
    <div class="space-y-3">${hintBlock(idx, step)}${wrongBox(idx, step)}${typed}
      <div class="flex flex-wrap items-center gap-2">
        ${state.tryOpen[idx] ? '' : `<button type="button" id="try-btn" data-action="openTry" data-args="[${idx}]" class="px-4 py-2 rounded-full text-sm font-medium bg-m3-bg border border-m3-border hover:border-m3-blue">✍️ Or type your own answer</button>`}
        ${hintLabel ? `<button type="button" id="hint-btn" data-action="handleHint" data-args="[${idx}]" class="px-4 py-2 rounded-full text-sm font-medium bg-m3-bg border border-m3-border hover:bg-m3-amberSoft hover:text-m3-amberText">💡 ${hintLabel}</button>` : ''}
        ${skipButton(idx, canReveal)}
      </div></div>`;
}

function stepHtml(idx) {
  const steps = lessonSteps();
  const step = steps[idx];
  const meta = LESSON_TAGS[step.tag] || LESSON_TAGS.concept;
  const done = Boolean(state.completedNodes[idx]);
  const mode = stepMode(step);
  const mi = MODE_INFO[mode];
  let body;
  if (mode === 'scenario_star') {
    body = scenarioBody(idx, step, done);
  } else {
    const cta = !done && !state.tryOpen[idx]
      ? `<div class="pt-1 flex flex-wrap items-center gap-3"><button type="button" id="try-btn" data-action="openTry" data-args="[${idx}]" class="inline-flex items-center gap-2 px-6 py-3 rounded-full text-sm font-bold text-white bg-m3-green hover:opacity-90 shadow-m3-sm">I've read this — test me <span class="material-symbols-outlined text-[20px]">arrow_downward</span></button>${skipButton(idx, false)}</div>`
      : '';
    body = `${teachBlock(step)}${flowBlock(step, idx)}${cta}${done ? successBlock(idx, step) : state.tryOpen[idx] ? tryBlock(idx, step) : ''}`;
  }
  return `<article data-step="${idx}" data-mode="${mode}" class="space-y-6 fade-slide-in">
    <header class="space-y-1.5">
      <div class="flex flex-wrap items-center gap-2"><span class="px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${meta.pill}">${meta.label}</span><span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${mi.cls}" data-mode-badge title="How this step teaches"><span class="material-symbols-outlined text-[13px]" aria-hidden="true">${mi.icon}</span>${mi.label}</span><span class="font-mono text-[11px] font-semibold text-m3-muted">Step ${idx + 1} of ${steps.length}</span>${state.revealed[idx] ? '<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-m3-amberSoft text-m3-amberText">For review</span>' : ''}</div>
      <h2 id="step-heading" tabindex="-1" class="font-display text-2xl sm:text-3xl font-extrabold text-m3-text tracking-tight focus:outline-none">${escapeHtml(step.title)}</h2>
    </header>
    ${body}
  </article>`;
}

function summaryHtml() {
  const steps = lessonSteps();
  const m = lessonMastery();
  const streak = window.StepcheckHistory ? StepcheckHistory.streaks().current : 0;
  const rows = steps.map((s, i) => {
    const review = state.revealed[i] || state.usedHintOrRetry[i];
    return `<li class="flex items-center gap-2.5 text-sm"><span class="material-symbols-outlined icon-filled text-[18px] ${review ? 'text-m3-amberText' : 'text-m3-green'}">${review ? 'flag' : 'check_circle'}</span><span class="flex-1 min-w-0 truncate">${escapeHtml(s.title)}</span><span class="text-[11px] font-semibold ${review ? 'text-m3-amberText' : 'text-m3-green'}">${review ? 'Review' : 'Clean'}</span></li>`;
  }).join('');
  return `<article class="space-y-6 fade-slide-in">
    <header class="flex flex-wrap items-center gap-5">${trophySvg()}
      <div class="space-y-2 min-w-[220px] flex-1"><h2 id="summary-heading" tabindex="-1" class="font-display text-2xl sm:text-3xl font-extrabold text-m3-text tracking-tight focus:outline-none">Lesson complete 🎉</h2>
        <div class="flex flex-wrap items-center gap-2"><span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${m.cls}"><span class="material-symbols-outlined icon-filled text-[16px]">${m.icon}</span>${m.label}</span>
          <span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-m3-amberSoft text-m3-amberText border border-m3-amber/40"><span class="material-symbols-outlined icon-filled text-[16px]">local_fire_department</span>${streak}-day streak</span></div></div></header>
    <section class="max-w-2xl space-y-2"><p class="text-[11px] font-bold uppercase tracking-wide text-m3-muted">Your steps</p><ul class="space-y-1.5">${rows}</ul></section>
    <p class="text-sm text-m3-muted max-w-2xl">Next: write the rule in one sentence below, then take it into real life and book a study session to revisit it.</p>
  </article>`;
}

function renderMilestones() {
  renderAiPlan('lesson');
  const container = document.getElementById('milestones-container');
  const steps = lessonSteps();
  if (!container || !steps.length) return;
  if (state.summaryOpen && !lessonDone()) state.summaryOpen = false;
  if (!Number.isInteger(state.viewIdx) || state.viewIdx < 0 || state.viewIdx >= steps.length) state.viewIdx = Math.min(state.currentNodeIdx, steps.length - 1);
  renderRail();
  const tb = document.getElementById('teachback-card');
  tb.classList.toggle('hidden', !state.summaryOpen);
  if (state.summaryOpen) document.getElementById('teachback-prompt-text').textContent = state.analysis.teach_back_prompt || '';
  container.innerHTML = state.summaryOpen ? summaryHtml() : stepHtml(state.viewIdx);
}

// ---------------- actions ----------------
function openTry(idx) {
  state.tryOpen[idx] = true;
  renderMilestones();
  const t = document.getElementById('attempt-input');
  if (t) { t.scrollIntoView({ block: 'center', behavior: 'smooth' }); t.focus({ preventScroll: true }); }
}

function revealNextHint(idx) {
  const step = lessonSteps()[idx];
  state.hintLevel[idx] = Math.min(3, (state.hintLevel[idx] || 0) + 1);
  state.hintsShown[idx] = stepHints(step)[state.hintLevel[idx] - 1];
}

function handleHint(idx) {
  const step = lessonSteps()[idx];
  if (!step || state.completedNodes[idx]) return;
  state.usedHintOrRetry[idx] = true;
  state.tryOpen[idx] = true;
  revealNextHint(idx);
  renderMilestones();
  const last = document.querySelector('#try-section [data-hint-tier]:last-of-type');
  if (last) last.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

async function handleCheckStep(idx) {
  const step = lessonSteps()[idx];
  if (!step || state.completedNodes[idx]) return;
  state.tryOpen[idx] = true;
  const attempt = (state.attempts[idx] || '').trim();
  if (!attempt) {
    state.stepFeedback[idx] = { passed: false, soft: true, message: 'Write a short answer first, or open a hint if you are not sure where to start.' };
    renderMilestones();
    return;
  }

  let res;
  try {
    res = await API.checkStep({ ...stepContext(step), attempt, request_hint: false });
  } catch (err) {
    showError('Step check failed', err.userMessage || 'Could not verify this step right now. Please try again.');
    return;
  }
  if (res.passed) {
    state.completedNodes[idx] = true;
    state.stepFeedback[idx] = { passed: true, message: res.feedback || 'Verified. Nice work.' };
    if (idx + 1 < lessonSteps().length) state.currentNodeIdx = Math.max(state.currentNodeIdx, idx + 1);
  } else {
    state.failCounts[idx] += 1;
    state.usedHintOrRetry[idx] = true;
    if (res.needs_micro_drill || state.failCounts[idx] >= 2) state.microDrillVisible[idx] = true;
    if ((state.hintLevel[idx] || 0) < 3) revealNextHint(idx);          // a wrong answer opens the next tier, never a dead end
    state.stepFeedback[idx] = { passed: false, message: res.feedback || 'Not quite yet.' };
  }

  renderStoryboard();
  await renderDynamicMermaid();
  renderMilestones();
  updateProgress();
}

// Mode B: pick an action. The right one completes the step and reveals the rule; a wrong one explains why, and the
// learner can try another (the next hint tier opens too).
function chooseOption(idx, optIdx) {
  const step = lessonSteps()[idx];
  const o = step && step.situation && step.situation.options[optIdx];
  if (!o || state.completedNodes[idx] || (state.triedOptions[idx] || []).includes(optIdx)) return;
  state.tryOpen[idx] = state.tryOpen[idx] || false;
  if (o.ok) {
    state.chosenOption[idx] = optIdx;
    state.completedNodes[idx] = true;
    state.stepFeedback[idx] = { passed: true, message: o.why || 'That is the best action here.' };
    if (idx + 1 < lessonSteps().length) state.currentNodeIdx = Math.max(state.currentNodeIdx, idx + 1);
  } else {
    state.triedOptions[idx] = [...(state.triedOptions[idx] || []), optIdx];
    state.failCounts[idx] += 1;
    state.usedHintOrRetry[idx] = true;
    if ((state.hintLevel[idx] || 0) < 3) revealNextHint(idx);
    state.stepFeedback[idx] = { passed: false, option: true, message: o.why || 'That choice does not solve the problem.' };
  }
  renderStoryboard();
  renderDynamicMermaid();
  renderMilestones();
  updateProgress();
}

// "Show Answer & Explain Why" / "Skip check & show explanation": never trapped. The step counts as done, but is marked for review.
function revealAnswer(idx) {
  const step = lessonSteps()[idx];
  if (!step || state.completedNodes[idx]) return;
  state.revealed[idx] = true;
  state.usedHintOrRetry[idx] = true;
  state.completedNodes[idx] = true;
  state.stepFeedback[idx] = { passed: true, message: 'Here is the answer and why it works.' };
  if (idx + 1 < lessonSteps().length) state.currentNodeIdx = Math.max(state.currentNodeIdx, idx + 1);
  renderStoryboard();
  renderDynamicMermaid();
  renderMilestones();
  updateProgress();
}

function continueStep(idx) {
  const n = lessonSteps().length;
  if (idx + 1 >= n) { completeLesson(); return; }
  state.viewIdx = idx + 1;
  state.summaryOpen = false;
  renderMilestones();
  syncStepUrl();
  scrollToStage();
}

function goToStep(i) {
  if (!stepUnlocked(i)) return;
  state.viewIdx = i;
  state.summaryOpen = false;
  state.railOpen = false;
  setCanvasView('lesson');
  renderMilestones();
  syncStepUrl();
  scrollToStage();
}

function completeLesson() {
  if (!lessonDone()) return;
  state.summaryOpen = true;
  state.railOpen = false;
  setCanvasView('lesson');
  renderMilestones();
  syncStepUrl();
  scrollToStage();
}
function openSummary() { completeLesson(); }

function toggleRail() { state.railOpen = !state.railOpen; renderRail(); }
function replayFlow(idx) { state.flowSeen[idx] = false; renderMilestones(); }
// Story mode / Diagram mode for the Show picture. Remembered across lessons.
function setShowMode(mode) {
  storySetMode(mode);
  state.flowSeen[state.viewIdx] = false;
  renderMilestones();
  const b = document.querySelector(`[data-show-mode="${mode}"]`);
  if (b) b.focus({ preventScroll: true });
}
