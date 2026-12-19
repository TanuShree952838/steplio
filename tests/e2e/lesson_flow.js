/* Browser regression for the lesson stage. Runs inside the real page (headless Chrome) and writes its measurements as
   JSON into <pre id="RESULT">; tests/e2e/run.py turns them into assertions. No inline handlers are used anywhere:
   the script drives the page by clicking real controls. */
(async () => {
  const R = {};
  const $ = (id) => document.getElementById(id);
  const q = (s) => document.querySelector(s);
  const qa = (s) => [...document.querySelectorAll(s)];
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const click = (el) => { if (!el) throw new Error('missing control'); el.click(); };
  const csp = []; document.addEventListener('securitypolicyviolation', (e) => csp.push(e.violatedDirective));
  const errs = []; window.addEventListener('unhandledrejection', (e) => errs.push(String(e.reason))); window.addEventListener('error', (e) => errs.push(e.message));
  const heading = () => (q('#step-heading') || {}).textContent;
  const type = (txt) => { const t = $('attempt-input'); t.value = txt; t.dispatchEvent(new Event('input', { bubbles: true })); };
  const check = async () => { click(q('[data-action=handleCheckStep]')); await sleep(900); };
  const tiers = () => qa('#try-section [data-hint-tier]').map((e) => Number(e.getAttribute('data-hint-tier')));
  const out = () => { const p = document.createElement('pre'); p.id = 'RESULT'; p.textContent = JSON.stringify(R); document.body.appendChild(p); };

  try {
    // ---- Include paid is OFF and stays off (Library) ----
    StepcheckRouter.navigate('/library'); await sleep(200);
    const tg = $('lib-paid-toggle');
    $('lib-search').value = 'scam'; $('lib-search').dispatchEvent(new Event('input'));
    R.libraryPaidDefaultOff = tg.getAttribute('aria-checked') === 'false' && StepcheckLibrary.state.paid === false;
    StepcheckRouter.navigate('/');

    // ---- a real lesson through the real API path (scripted Gemini) ----
    $('topic-input').value = 'Spot a UPI scam';
    await handleAnalyze(); await sleep(600);
    R.steps = state.analysis.steps.length;

    // 1. layout: reading first
    const main = $('main-stage-card').getBoundingClientRect(), rail = $('step-rail-wrap').getBoundingClientRect(), W = window.innerWidth;
    R.mainPct = main.width / W * 100; R.railPct = rail.width / W * 100;
    R.railRows = qa('#step-rail [data-rail-step]').length;
    R.lockedPct = qa('#step-rail [data-rail-step][disabled]').reduce((a, b) => a + b.getBoundingClientRect().width * b.getBoundingClientRect().height, 0) / (W * window.innerHeight) * 100;

    // 2. teach before try
    R.teachFirst = { concept: !!q('[aria-label=Learn] p'), analogy: q('[aria-label=Learn]').textContent.includes('Think of it like this'), flow: !!q('[aria-label="See it"] svg'), tryHidden: !$('try-section'), cta: !!$('try-btn') };
    click($('try-btn')); await sleep(100);
    R.tryAfterCta = !!$('try-section');

    // 3. three hints reveal in order on wrong attempts and on hint clicks
    type('nope'); await check(); R.afterWrong1 = tiers();
    R.noRedBanner = !q('#try-section .bg-m3-redSoft');
    type('still no'); await check(); R.afterWrong2 = tiers();
    R.revealVisibleAfter2 = !!$('reveal-btn');
    click($('hint-btn')); await sleep(100); R.afterHintClick = tiers();
    R.hintBtnGone = !$('hint-btn');

    // 4. pass, then Continue advances
    type('good answer, verify in your own app'); await check();
    const cont = $('step-continue-btn');
    R.continueText = cont ? cont.textContent.replace(/\s+/g, ' ').trim() : null;
    R.railCheckShown = qa('#step-rail [data-rail-step="0"] .icon-filled').length > 0;
    const t1 = heading(); click(cont); await sleep(250);
    R.advance = { before: t1, after: heading(), activeRail: (q('#step-rail [aria-current=step]') || {}).dataset?.railStep, hash: location.hash, viewIdx: state.viewIdx, tryHidden: !$('try-section') };

    // 5. step 2: Show Answer & Explain Why after repeated misses, step is marked for review
    click($('try-btn')); type('x'); await check(); type('y'); await check();
    click($('reveal-btn')); await sleep(200);
    R.reveal = { success: !!$('step-success'), explained: $('step-success').textContent.includes('The answer, and why'), revealed: state.revealed.slice() };
    click($('step-continue-btn')); await sleep(200);

    // 6. steps 3 and 4 -> final button -> summary
    for (let i = 2; i < state.analysis.steps.length; i++) {
      click($('try-btn')); type('good answer'); await check();
      R['step' + (i + 1) + 'Btn'] = $('step-continue-btn').textContent.replace(/\s+/g, ' ').trim();
      if (i < state.analysis.steps.length - 1) { click($('step-continue-btn')); await sleep(200); }
    }
    R.takeawayHiddenBeforeSummary = $('takeaway-card').classList.contains('hidden');
    click($('step-continue-btn')); await sleep(400);
    R.summary = {
      hash: location.hash, heading: (q('#summary-heading') || {}).textContent,
      badge: !!q('#milestones-container .border.rounded-full'), streak: /\d+-day streak/.test($('milestones-container').textContent),
      takeaway: !$('takeaway-card').classList.contains('hidden'), teachback: !$('teachback-card').classList.contains('hidden'),
      schedule: qa('#takeaway-card button').some((b) => b.textContent === 'Schedule Study Session'),
      persisted: !!StepcheckHistory.data().sessions[0].completedAt && StepcheckHistory.data().sessions[0].passed === state.analysis.steps.length,
    };
    // no inline handlers or scripts anywhere in the live DOM
    R.inlineHandlers = qa('*').filter((e) => [...e.attributes].some((a) => /^on/i.test(a.name))).length;
    R.inlineScripts = qa('script:not([src])').length;
  } catch (e) { R.error = String(e) + (e.stack || ''); }
  R.unhandled = errs; R.csp = csp;
  out();
})();
