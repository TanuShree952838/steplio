/* Analyze flow: call the backend, show progress, route to the workspace or a coach. */
// -----------------------------------------------------------------------
// 8. ANALYZE & ROUTING TO WORKSPACE / SPECIALIZED COACHES
// -----------------------------------------------------------------------
async function handleAnalyze(clarificationText = '') {
  hideError();
  const inputEl = document.getElementById('topic-input');
  const text = inputEl.value.trim();
  if (!text && !state.imageB64) {
    showError('Enter a topic first', 'Type a question, pick a starter chip, or upload a photo.');
    inputEl.focus();
    return;
  }

  const lower = text.toLowerCase();
  // Route specialized interactive sandboxes cleanly when requested
  if (!state.imageB64 && !clarificationText) {
    if (lower.includes('pronunciation') && lower.includes('vocab')) {
      openEnglishCoach();
      return;
    }
    if (lower.includes('newborn') && lower.includes('speech') || lower.includes('0–36')) {
      openBabySpeechGuide();
      return;
    }
  }

  state.inputText = text;
  state.lastAnalyze = { clarificationText };
  hideAllMainViews();
  StepcheckProgress.startProgress(targetStepCount(state.durationMinutes));
  document.getElementById('loading-skeleton').classList.remove('hidden');
  document.getElementById('start-btn').disabled = true;

  try {
    const data = await API.analyze({
      text: text || 'Analyze uploaded image',
      image_b64: state.imageB64,
      audience: DEPTH_TO_AUDIENCE[state.depthLevel] || 'citizen',
      depth: state.depthLevel,
      minutes: state.durationMinutes,
      clarification: clarificationText || undefined,
    });
    await StepcheckProgress.finishProgress();
    await applyAnalysis(data, { clarified: Boolean(clarificationText), sample: false });
  } catch (err) {
    console.warn('analyze failed:', err && err.message);
    StepcheckProgress.showAnalyzeError(err, StepcheckFallbacks.guessKey(text));
  } finally {
    StepcheckProgress.stopProgress();
    document.getElementById('loading-skeleton').classList.add('hidden');
    document.getElementById('start-btn').disabled = false;
  }
}

function retryAnalyze() {
  StepcheckProgress.hideAnalyzeError();
  handleAnalyze(state.lastAnalyze?.clarificationText || '');
}

async function loadSampleBreakdown() {
  StepcheckProgress.hideAnalyzeError();
  const text = document.getElementById('topic-input').value.trim() || state.inputText;
  const data = StepcheckFallbacks.getFallbackBreakdown(text, state.durationMinutes);
  await applyAnalysis(data, { clarified: false, sample: true });
}

async function applyAnalysis(data, { clarified, sample }) {
  const n = data.steps.length;
  state.analysis = data;
  state.isSample = sample;
  state.currentNodeIdx = 0;
  state.completedNodes = Array(n).fill(false);
  state.attempts = Array(n).fill('');
  state.hintsShown = Array(n).fill('');
  state.stepFeedback = Array(n).fill(null);
  state.failCounts = Array(n).fill(0);
  state.usedHintOrRetry = Array(n).fill(false);
  state.microDrillVisible = Array(n).fill(false);
  state.teachBackDone = false;
  state.teachBackMastered = false;
  state.teachBackScore = null;
  state.sessionId = null;
  state.clarityDismissed = clarified;
  state.canvasView = 'lesson';
  state.showMermaidRaw = false;
  initLessonUi(n);
  resetResources();
  await renderWorkspace();
  document.getElementById('sample-banner').classList.toggle('hidden', !sample);
}

async function renderWorkspace() {
  const data = state.analysis;
  if (!data) return;

  hideAllMainViews();
  updateTopNav('learn');
  document.getElementById('workspace-section').classList.remove('hidden');
  document.getElementById('ws-topic-title').textContent = data.topic_title;
  document.getElementById('radar-status-pill').classList.add('hidden');

  const banner = document.getElementById('clarity-banner');
  if (data.clarity_check?.question && !state.clarityDismissed) {
    document.getElementById('clarity-question').textContent = data.clarity_check.question;
    toggleClarityEdit(false);
    banner.classList.remove('hidden');
  } else {
    banner.classList.add('hidden');
  }

  document.getElementById('teachback-card').classList.add('hidden');
  document.getElementById('teachback-input').value = '';
  document.getElementById('teachback-result').classList.add('hidden');
  document.getElementById('teachback-form-wrap').classList.remove('hidden');
  document.getElementById('teachback-inline-error').classList.add('hidden');
  document.getElementById('radar-summary-box').classList.add('hidden');

  renderStoryboard();
  await renderDynamicMermaid();
  setCanvasView(state.canvasView);
  renderMilestones();
  updateProgress();
}
