/* Browser check for: voice and tone selector, "How AI approached this", and Story / Diagram mode. */
(async () => {
  const R = {};
  const $ = (id) => document.getElementById(id);
  const q = (s) => document.querySelector(s);
  const qa = (s) => [...document.querySelectorAll(s)];
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const csp = []; document.addEventListener('securitypolicyviolation', (e) => csp.push(e.violatedDirective));
  const errs = []; window.addEventListener('unhandledrejection', (e) => errs.push(String(e.reason))); window.addEventListener('error', (e) => errs.push(e.message));
  const shown = (el) => !!el && el.getClientRects().length > 0;
  try {
    // ---------- lesson via the real API path ----------
    $('topic-input').value = 'Spot a UPI scam';
    await handleAnalyze(); await sleep(600);

    // ---------- 3. Story / Diagram mode ----------
    localStorage.removeItem('steplio_show_mode');
    renderMilestones();
    const mode = () => (q('#milestones-container [data-show]') || {}).dataset?.show;
    R.story = { first: mode(), frames: qa('[data-story-frame]').length, svgs: qa('[data-story-frame] svg').length, toggle: qa('[data-show-mode]').map((b) => b.dataset.showMode + ':' + b.getAttribute('aria-pressed')) };
    q('[data-show-mode=diagram]').click(); await sleep(60);
    R.story.afterDiagram = { mode: mode(), frames: qa('[data-story-frame]').length, flow: !!q('[data-mode-pane=diagram] svg'), saved: localStorage.getItem('steplio_show_mode'), pressed: q('[data-show-mode=diagram]').getAttribute('aria-pressed') };
    q('[data-show-mode=story]').click(); await sleep(60);
    R.story.afterStory = { mode: mode(), frames: qa('[data-story-frame]').length, saved: localStorage.getItem('steplio_show_mode') };
    q('[data-show-mode=diagram]').click(); await sleep(60);
    q('[data-action=setCanvasView][data-args=\'["mermaid"]\']').click(); await sleep(60);
    R.story.flowchartLink = state.canvasView; setCanvasView('lesson');
    R.story.noMarkupFromModel = !qa('[data-story-frame] svg').some((s) => /<script|onload=/i.test(s.outerHTML));

    // ---------- 2. How AI approached this ----------
    const tgl = $('ai-plan-toggle-lesson');
    R.plan = { visible: shown($('ai-plan-card')), closedAtStart: tgl.getAttribute('aria-expanded') === 'false' && !shown($('ai-plan-body-lesson')) };
    tgl.click(); await sleep(60);
    R.plan.open = { expanded: $('ai-plan-toggle-lesson').getAttribute('aria-expanded'), body: shown($('ai-plan-body-lesson')),
      steps: qa('#ai-plan-card [data-ai-plan=steps] li').length, tradeoff: (q('#ai-plan-card [data-ai-plan=tradeoff]') || {}).textContent, pitch: (q('#ai-plan-card [data-ai-plan=pitch]') || {}).textContent,
      matches: state.analysis.ai_plan.steps.length };
    $('ai-plan-toggle-lesson').click(); await sleep(30); R.plan.closedAgain = !shown($('ai-plan-body-lesson'));
    // Prompt Lab shows one too
    StepcheckRouter.navigate('/prompt-lab'); await sleep(150);
    $('pl-idea-input').value = 'help me check an sms'; await handleUpgradePrompt(); await sleep(200);
    R.plan.prompt = { visible: shown($('pl-ai-plan')) };
    $('ai-plan-toggle-prompt').click(); await sleep(50);
    R.plan.prompt.steps = qa('#pl-ai-plan [data-ai-plan=steps] li').length; R.plan.prompt.pitch = (q('#pl-ai-plan [data-ai-plan=pitch]') || {}).textContent;
    StepcheckRouter.navigate('/'); await sleep(100);

    // ---------- 1. Voice and tone ----------
    localStorage.removeItem('steplio_tts_voice'); localStorage.removeItem('steplio_tts_tone');
    StepcheckTTS.speak('Hello there');
    StepcheckTTS.state.paused = true; StepcheckTTS.state.speaking = false;      // keep the bar up without making real sound
    StepcheckTTS.setTone('calm'); R.bar = { visible: shown($('tts-player')) };
    const V = (name, lang) => ({ name, lang, voiceURI: name, default: false, localService: true });
    const fakes = [V('Google UK English Female', 'en-GB'), V('Microsoft Heera - English (India)', 'en-IN'), V('Google हिन्दी', 'hi-IN'), V('Microsoft Zira', 'en-US')];
    speechSynthesis.getVoices = () => fakes;
    speechSynthesis.dispatchEvent(new Event('voiceschanged')); await sleep(50);
    const sel = $('tts-voice');
    R.voice = {
      groups: [...sel.querySelectorAll('optgroup')].map((g) => g.label),
      auto: [...sel.querySelector('optgroup').children].map((o) => o.textContent),
      heeraUnderIndian: [...sel.querySelectorAll('optgroup')].find((g) => g.label === 'Indian English').textContent.includes('Heera'),
      hindiListed: [...sel.querySelectorAll('optgroup')].find((g) => g.label === 'Hindi / Hinglish-friendly').textContent.includes('हिन्दी'),
      defaultPick: StepcheckTTS.resolve().voice.name,
    };
    const pick = async (v) => { sel.value = v; sel.dispatchEvent(new Event('change', { bubbles: true })); await sleep(30); const r = StepcheckTTS.resolve(); return { name: r.voice && r.voice.name, group: r.group, note: r.note }; };
    R.voice.hi = await pick('auto:hi'); R.voice.global = await pick('auto:global'); R.voice.in = await pick('auto:in');
    R.voice.saved = localStorage.getItem('steplio_tts_voice');
    // no hi-IN / en-IN voice in this "browser": note instead of silence
    speechSynthesis.getVoices = () => [V('Google UK English Female', 'en-GB')];
    speechSynthesis.dispatchEvent(new Event('voiceschanged')); await sleep(30);
    R.voice.noIndian = await pick('auto:hi'); R.voice.noteShown = shown($('tts-note')) && $('tts-note').textContent;
    speechSynthesis.getVoices = () => fakes; speechSynthesis.dispatchEvent(new Event('voiceschanged')); await sleep(30);
    // tones
    R.tones = { buttons: qa('#tts-tones button').map((b) => b.textContent) };
    for (const [key, label] of [['calm', 'Calm Mentor'], ['friendly', 'Friendly Peer'], ['quick', 'Quick Recap']]) {
      qa('#tts-tones button').find((b) => b.textContent === label).click(); await sleep(30);
      const c = StepcheckTTS.settings();
      R.tones[key] = { rate: c.rate, pitch: c.pitch, pressed: qa('#tts-tones button').find((b) => b.textContent === label).getAttribute('aria-pressed'), saved: localStorage.getItem('steplio_tts_tone') };
    }
    // the cloud hook still gets lang, speed and pitch
    R.cloudPayload = { lang: StepcheckTTS.settings().group, rate: StepcheckTTS.settings().rate };
    R.inlineHandlers = qa('*').filter((e) => [...e.attributes].some((a) => /^on/i.test(a.name))).length;
  } catch (e) { R.error = String(e) + (e.stack || ''); }
  R.unhandled = errs; R.csp = csp;
  const p = document.createElement('pre'); p.id = 'RESULT'; p.textContent = JSON.stringify(R); document.body.appendChild(p);
})();
