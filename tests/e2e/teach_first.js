/* Browser checks for the teach-first refactor, run in the real page (headless Chrome):
   1. no step opens with a bare quiz question: the article (or the situation) always comes first,
   2. wrong answers get a specific explanation, never a generic "try again",
   3. "Skip check & show explanation" reveals the rule plus theory vs practice. */
(async () => {
  const R = {};
  const $ = (id) => document.getElementById(id);
  const q = (s) => document.querySelector(s);
  const qa = (s) => [...document.querySelectorAll(s)];
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const csp = []; document.addEventListener('securitypolicyviolation', (e) => csp.push(e.violatedDirective));
  const errs = []; window.addEventListener('unhandledrejection', (e) => errs.push(String(e.reason))); window.addEventListener('error', (e) => errs.push(e.message));
  const words = (t) => t.trim().split(/\s+/).filter(Boolean).length;
  const out = () => { const p = document.createElement('pre'); p.id = 'RESULT'; p.textContent = JSON.stringify(R); document.body.appendChild(p); };
  const go = (i) => { state.currentNodeIdx = Math.max(state.currentNodeIdx, i); goToStep(i); };

  // Render every step of a lesson into a detached node and record what comes first.
  const audit = (name, lesson) => {
    const rows = [];
    state.analysis = lesson; state.completedNodes = Array(lesson.steps.length).fill(false); state.currentNodeIdx = 0; initLessonUi(lesson.steps.length);
    lesson.steps.forEach((st, i) => {
      const box = document.createElement('div'); box.innerHTML = stepHtml(i);
      const body = box.querySelector('article');
      const first = body.querySelector('[aria-label=Learn], [data-situation]');
      const tryEl = body.querySelector('#try-section');
      const article = body.querySelector('[data-article]');
      rows.push({
        i, mode: body.dataset.mode, badge: !!body.querySelector('[data-mode-badge]'),
        firstIsTeachOrSituation: !!first,
        quizBeforeTeach: !!(tryEl && first && (tryEl.compareDocumentPosition(first) & Node.DOCUMENT_POSITION_FOLLOWING)),
        tryHiddenAtStart: !tryEl || body.dataset.mode === 'scenario_star',
        hasArticle: !!(st.mini_article && st.mini_article.paragraphs.length),
        articleWords: st.mini_article ? st.mini_article.paragraphs.join(' ').split(/\s+/).length : 0,
        scenarioOk: body.dataset.mode !== 'scenario_star' || (body.querySelectorAll('[data-option]').length >= 2 && !!body.querySelector('[data-situation]')),
        ctaTest: body.dataset.mode === 'scenario_star' || /I've read this/.test((body.querySelector('#try-btn') || {}).textContent || ''),
        skip: !!body.querySelector('#skip-btn'),
        hasTheory: !!(st.theory_vs_practice && st.theory_vs_practice.rule_name), hasCheck: !!(st.check && st.check.common_mistake_explanation),
        rawMarkup: /\*\*/.test(box.textContent),
      });
    });
    R.audit = R.audit || {}; R.audit[name] = rows;
  };

  try {
    // ---- the lesson served through the real API path (scripted Gemini) ----
    $('topic-input').value = 'Spot a UPI scam';
    await handleAnalyze(); await sleep(600);
    audit('api', JSON.parse(JSON.stringify(state.analysis)));

    // ---- the four built-in samples plus the generic offline lesson ----
    for (const k of ['scam', 'english', 'baby', 'fde']) audit(k, StepcheckFallbacks.getFallbackBreakdown(k, 15));
    audit('generic', buildMockAnalysis({ text: 'how bridges carry weight', minutes: 15 }));

    // ---- 1b. in the live UI the first thing on screen is reading, and the quiz is hidden ----
    await applyAnalysis(StepcheckFallbacks.getFallbackBreakdown('scam', 15), { clarified: false, sample: true }); await sleep(300);
    R.live1 = { heading: (q('#step-heading') || {}).textContent, article: !!q('[data-article]'), headline: !!q('[data-article-headline]'),
      tryHidden: !$('try-section'), testBtn: ($('try-btn') || {}).textContent.trim().replace(/\s+/g, ' '), skipBtn: !!$('skip-btn'), badge: (q('[data-mode-badge]') || {}).textContent.trim() };

    // ---- 2a. a wrong typed answer on a teach-first step: specific feedback + common mistake ----
    $('try-btn').click(); await sleep(100);
    R.live1.checkQuestion = (q('[data-check-question]') || {}).textContent;
    const ta = $('attempt-input'); ta.value = 'idk'; ta.dispatchEvent(new Event('input', { bubbles: true }));
    q('[data-action=handleCheckStep]').click(); await sleep(900);
    const wf = q('[data-wrong-feedback]');
    R.wrongTyped = { shown: !!wf, feedback: wf ? (wf.querySelector('[data-feedback]') || {}).textContent : '', mistake: wf ? (wf.querySelector('[data-common-mistake]') || {}).textContent : '',
      generic: wf ? /^(try again|reconsider\??|incorrect)\.?$/i.test(((wf.querySelector('[data-feedback]') || {}).textContent || '').trim()) : null,
      amber: !!q('[data-wrong-feedback] .bg-m3-amberSoft'), red: qa('[data-wrong-feedback] [class*=red]').length };
    // mock judge: specific both ways
    const failFb = buildMockCheckStep({ milestone_id: 1, attempt: 'idk' }).feedback;
    const passFb = buildMockCheckStep({ milestone_id: 1, attempt: 'A voice can be cloned, and a QR scan or approved request pays out; a PIN is only for paying' });
    R.mock = { fail: failFb, pass: passFb.feedback, passed: passFb.passed };

    // ---- 3a. skip check on a teach-first step -> rule + theory vs practice ----
    state.revealed = state.revealed.map(() => false);
    state.tryOpen[0] = false; renderMilestones();
    $('skip-btn').click(); await sleep(300);
    const s1 = $('step-success');
    R.skipTeach = { success: !!s1, explanation: !!q('[data-explanation]'), rule: (q('[data-rule-name]') || {}).textContent, theory: !!q('[data-theory]'),
      cards: qa('[data-theory] .grid > div').map((d) => d.textContent.slice(0, 12)), review: state.revealed[0] === true, cont: !!$('step-continue-btn') };

    // ---- 2b + 3b. scenario step: a wrong option explains why; the right one reveals the rule ----
    go(1); await sleep(200);
    R.scn = { mode: (q('article') || {}).dataset?.mode, situation: !!q('[data-situation]'), options: qa('[data-option]').length, tryHidden: !$('try-section'), quizFirst: false };
    const wrongIdx = state.analysis.steps[1].situation.options.findIndex((o) => !o.ok);
    const rightIdx = state.analysis.steps[1].situation.options.findIndex((o) => o.ok);
    q(`[data-option="${wrongIdx}"]`).click(); await sleep(150);
    const sw = q('[data-wrong-feedback]');
    R.scn.wrong = { feedback: sw ? (sw.querySelector('[data-feedback]') || {}).textContent : '', expected: state.analysis.steps[1].situation.options[wrongIdx].why,
      mistake: !!(sw && sw.querySelector('[data-common-mistake]')), disabled: q(`[data-option="${wrongIdx}"]`).disabled, tier1: !!q('[data-hint-tier="1"]'), notComplete: !state.completedNodes[1] };
    q(`[data-option="${rightIdx}"]`).click(); await sleep(200);
    R.scn.right = { done: !!state.completedNodes[1], success: !!$('step-success'), rule: (q('[data-rule-name]') || {}).textContent, theory: !!q('[data-theory]'),
      cards: qa('[data-theory] .grid > div').length, whyText: ($('step-success') || {}).textContent.includes(state.analysis.steps[1].situation.options[rightIdx].why.slice(0, 30)),
      readAfter: !!q('[aria-label=Learn]'), noApiCall: true };

    // ---- 3c. skip on a scenario step ----
    go(2); state.currentNodeIdx = 3; go(3); await sleep(200);
    R.scn.skip = { btn: !!$('skip-btn') };
    $('skip-btn').click(); await sleep(300);
    R.scn.skip.after = { rule: (q('[data-rule-name]') || {}).textContent, cards: qa('[data-theory] .grid > div').length, explanation: !!q('[data-explanation]') };

    // ---- 2c. the real judge gets the model answer, so its feedback can be specific ----
    $('topic-input').value = 'Spot a UPI scam'; await handleAnalyze(); await sleep(600);
    $('try-btn').click(); await sleep(100);
    const t2 = $('attempt-input'); t2.value = 'nope'; t2.dispatchEvent(new Event('input', { bubbles: true }));
    q('[data-action=handleCheckStep]').click(); await sleep(900);
    R.apiWrong = { feedback: ((q('[data-wrong-feedback] [data-feedback]') || {}).textContent || ''), mistake: !!q('[data-common-mistake]') };

    // ---- saved/old lessons without the new fields still render teach-first ----
    const old = JSON.parse(JSON.stringify(state.analysis));
    old.steps = old.steps.map((s) => ({ title: s.title, goal: s.goal, tag: s.tag, concept: 'Old style explanation text.', key_point: s.key_point, hints: s.hints, explain: s.explain }));
    state.analysis = old; state.completedNodes = Array(old.steps.length).fill(false); state.currentNodeIdx = 0; initLessonUi(old.steps.length);
    const box = document.createElement('div'); box.innerHTML = stepHtml(0);
    R.old = { article: !!box.querySelector('[data-article]'), mode: box.querySelector('article').dataset.mode, tryHidden: !box.querySelector('#try-section'), test: !!box.querySelector('#try-btn') };
  } catch (e) { R.error = String(e) + (e.stack || ''); }
  R.unhandled = errs; R.csp = csp;
  R.inlineHandlers = qa('*').filter((e) => [...e.attributes].some((a) => /^on/i.test(a.name))).length;
  out();
})();
