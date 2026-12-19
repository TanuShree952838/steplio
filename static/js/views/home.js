/* Home screen controls, duration and level pickers, and top-nav highlighting. */
// -----------------------------------------------------------------------
// 6. HOME CONTROLS & NAVIGATION
// -----------------------------------------------------------------------
if (window.mermaid) mermaid.initialize({
  startOnLoad: false,
  securityLevel: 'strict',
  theme: 'base',
  themeVariables: {
    primaryColor: '#E8F0FE',
    primaryTextColor: '#202124',
    primaryBorderColor: '#1A73E8',
    lineColor: '#5F6368',
    fontFamily: 'Plus Jakarta Sans, Inter, system-ui, sans-serif',
  },
});

function hideAllMainViews() {
  ['home-view', 'loading-skeleton', 'analyze-error-view', 'workspace-section', 'prompt-lab-view', 'english-coach-view', 'baby-speech-view', 'library-view', 'about-view', 'history-view']
    .forEach((id) => document.getElementById(id)?.classList.add('hidden'));
  if (window.StepcheckTTS) window.StepcheckTTS.stop();
}

// Highlights the nav link for the current page ('learn' and 'prompt' are the legacy mode names).
function updateTopNav(mode) {
  const path = { learn: '/', prompt: '/prompt-lab' }[mode] || mode;
  document.querySelectorAll('a.nav-link[data-nav]').forEach((a) => {
    const on = a.dataset.nav.split('#')[0] === path;
    if (a.id === 'streak-pill') return;
    a.className = `nav-link shrink-0 px-2.5 sm:px-3 py-1.5 rounded-full text-xs sm:text-[13px] transition-all ${on ? 'font-semibold bg-m3-blueSoft text-m3-blue' : 'font-medium text-m3-muted hover:text-m3-text hover:bg-m3-bg'}`;
    if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
}

function goHome(clear = true) {
  hideError();
  hideAllMainViews();
  updateTopNav('learn');
  if (clear) {
    document.getElementById('topic-input').value = '';
    clearUploadedImage();
  }
  document.getElementById('home-view').classList.remove('hidden');
  document.getElementById('topic-input').focus();
}

function setDuration(mins) {
  state.durationMinutes = mins;
  document.querySelectorAll('.dur-pill').forEach((btn) => {
    const active = Number(btn.dataset.dur) === mins;
    btn.className = active
      ? 'dur-pill px-2.5 py-0.5 rounded-full text-xs font-semibold bg-m3-blue text-white transition-all'
      : 'dur-pill px-2.5 py-0.5 rounded-full text-xs font-medium text-m3-muted hover:text-m3-text transition-all';
  });
  const steps = targetStepCount(mins);
  document.getElementById('home-step-hint').textContent = `${steps} visual steps · spoiler-free`;
}

function setDepth(depth) {
  state.depthLevel = depth;
  document.querySelectorAll('.depth-pill').forEach((btn) => {
    const active = btn.dataset.depth === depth;
    btn.className = active
      ? 'depth-pill px-2.5 py-0.5 rounded-full text-xs font-semibold bg-m3-blue text-white transition-all'
      : 'depth-pill px-2.5 py-0.5 rounded-full text-xs font-medium text-m3-muted hover:text-m3-text transition-all';
  });
}

// Starter chips prefill & focus — never auto-start
function prefillChip(text, mins, depth) {
  setDuration(mins);
  setDepth(depth);
  const input = document.getElementById('topic-input');
  input.value = text;
  input.focus();
}
