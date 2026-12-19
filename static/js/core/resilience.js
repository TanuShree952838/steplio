/* Visible progress and a recoverable error state for the AI breakdown call. */
(function () {
  'use strict';

  const $ = (id) => document.getElementById(id);
  let timers = [];
  let active = false;

  function stageLabels(steps) {
    return ['Analyzing topic...', `Structuring ${steps} visual steps...`, 'Generating spoiler-free check...', 'Finalizing lesson...'];
  }

  // The API does not stream, so stages advance on a timeline and the last one is
  // completed when the answer arrives. The wording promises nothing beyond that.
  function startProgress(steps) {
    stopProgress();
    active = true;
    const labels = stageLabels(steps);
    const list = $('analyze-stages');
    list.innerHTML = '';
    labels.forEach((label, i) => {
      const li = document.createElement('li');
      li.dataset.stage = String(i);
      li.className = 'flex items-center gap-2.5 text-sm transition-colors';
      li.innerHTML = '<span class="stage-dot w-5 h-5 rounded-full inline-flex items-center justify-center border border-m3-border text-m3-muted text-[11px]"></span><span class="stage-text"></span>';
      li.querySelector('.stage-text').textContent = label;
      list.appendChild(li);
    });
    $('analyze-note').textContent = '';
    setStage(0);
    [[2500, 1], [6500, 2], [11000, 3]].forEach(([ms, idx]) => timers.push(setTimeout(() => setStage(idx), ms)));
  }

  function setStage(idx) {
    if (!active) return;
    $('analyze-stages').querySelectorAll('li').forEach((li, i) => {
      const dot = li.querySelector('.stage-dot');
      const done = i < idx;
      const now = i === idx;
      li.className = `flex items-center gap-2.5 text-sm transition-colors ${now ? 'text-m3-text font-semibold' : done ? 'text-m3-muted' : 'text-m3-muted/60'}`;
      dot.className = `stage-dot w-5 h-5 rounded-full inline-flex items-center justify-center text-[11px] ${done ? 'bg-m3-green text-white' : now ? 'border-2 border-m3-blue' : 'border border-m3-border'}`;
      dot.textContent = done ? '✓' : '';
      dot.classList.toggle('animate-pulse', now);
    });
  }

  function noteProgress(msg) { $('analyze-note').textContent = msg; }

  async function finishProgress() {
    if (!active) return;
    setStage(3);
    await new Promise((r) => setTimeout(r, 220));
  }

  function stopProgress() {
    active = false;
    timers.forEach(clearTimeout);
    timers = [];
  }

  // ---- inline error state ----
  function showAnalyzeError(err, key) {
    stopProgress();
    const timedOut = err && err.kind === 'timeout';
    $('analyze-error-title').textContent = timedOut ? 'This is taking too long' : 'We could not build your breakdown';
    $('analyze-error-msg').textContent =
      (err && err.userMessage) ||
      (timedOut ? 'The AI did not answer in time, even after one retry.' : 'Something went wrong while generating your lesson.');
    $('analyze-error-sample-label').textContent = (window.StepcheckFallbacks.TOPICS[key] || {}).label || 'sample';
    ['home-view', 'loading-skeleton', 'workspace-section'].forEach((id) => $(id).classList.add('hidden'));
    $('analyze-error-view').classList.remove('hidden');
    $('analyze-retry-btn').focus();
  }

  function hideAnalyzeError() { $('analyze-error-view').classList.add('hidden'); }

  window.StepcheckProgress = { startProgress, finishProgress, stopProgress, noteProgress, showAnalyzeError, hideAnalyzeError };
})();
