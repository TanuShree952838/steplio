/* Quick-check answers, progress and the final teach-back. The lesson stage itself lives in lesson.js. */
// -----------------------------------------------------------------------
// 10. QUICK CHECK, PROGRESS & TEACH-BACK
// -----------------------------------------------------------------------
function answerMicroDrill(idx, optIdx) {
  const drill = state.analysis?.steps?.[idx]?.drill;
  const fb = document.getElementById(`drill-fb-${idx}`);
  if (!drill || !fb) return;
  const o = drill.opts[optIdx];
  fb.classList.remove('hidden');
  if (o.ok) {
    fb.className = 'text-sm text-m3-green font-medium';
    fb.textContent = `✓ ${drill.exp} Now say it in your own words above and press Check my answer.`;
  } else {
    state.usedHintOrRetry[idx] = true;
    fb.className = 'text-sm text-m3-amberText';
    fb.textContent = 'Almost. Think about the comparison in the lesson and try another option.';
  }
}

function updateProgress() {
  const total = state.analysis?.steps?.length || 4;
  const done = state.completedNodes.filter(Boolean).length;
  const pct = Math.round((done / total) * 100);
  document.getElementById('progress-bar-fill').style.width = `${pct}%`;
  document.getElementById('progress-label').textContent = `${Math.min(total, done + (done === total ? 0 : 1))} of ${total}`;
}

async function handleTeachBack() {
  const val = document.getElementById('teachback-input').value.trim();
  const err = document.getElementById('teachback-inline-error');
  err.classList.add('hidden');
  if (!val) { err.textContent = 'Write one sentence summarizing the core rule.'; err.classList.remove('hidden'); return; }

  const steps = state.analysis?.steps || [];
  const btn = document.getElementById('teachback-submit-btn');
  btn.disabled = true;
  let res;
  try {
    res = await API.teachBack({
      topic: state.analysis.topic_title,
      audience: DEPTH_TO_AUDIENCE[state.depthLevel] || 'citizen',
      depth: state.depthLevel,
      teach_back_prompt: state.analysis.teach_back_prompt || '',
      response: val,
      milestones: steps.map((s) => ({ id: s.id, title: s.title, description: s.goal || s.summary || '' })),
    });
  } catch (e) {
    showError('Teach-back check failed', e.userMessage || 'Please try submitting your summary again.');
    return;
  } finally {
    btn.disabled = false;
  }

  // Merge the AI's per-step radar with the local hint/retry signal.
  const radar = Array.isArray(res.radar) ? res.radar : [];
  radar.forEach((r) => {
    const i = steps.findIndex((s) => s.id === r.milestone_id);
    if (i >= 0 && r.status !== 'solid') state.usedHintOrRetry[i] = true;
  });
  const mis = res.misconception;

  const box = document.getElementById('teachback-result');
  box.classList.remove('hidden');
  document.getElementById('teachback-result-feedback').textContent = res.feedback || '';
  document.getElementById('teachback-score-badge').textContent = `${res.score}/5`;
  const radarSummary = document.getElementById('radar-summary-box');

  if (res.mastered) {
    state.teachBackDone = true;
    state.teachBackMastered = true;
    state.teachBackScore = Number(res.score) || null;
    document.getElementById('teachback-form-wrap').classList.add('hidden');
    document.getElementById('teachback-retry-btn').classList.add('hidden');
    box.className = 'p-4 rounded-xl border bg-m3-greenSoft border-m3-green/25 text-m3-green space-y-2.5 fade-slide-in';
    document.getElementById('teachback-result-icon').textContent = 'workspace_premium';
    document.getElementById('teachback-result-title').textContent = 'Mastered';

    const reviewCount = state.usedHintOrRetry.filter(Boolean).length;
    radarSummary.textContent = reviewCount > 0
      ? `Misconception Radar: ${reviewCount} step(s) flagged in amber on your Storyboard/Flowchart for quick review.`
      : 'Misconception Radar: All steps cleared cleanly with zero traps missed!';
    radarSummary.classList.remove('hidden');
    document.getElementById('radar-status-pill').classList.remove('hidden');
  } else {
    document.getElementById('teachback-retry-btn').classList.remove('hidden');
    box.className = 'p-4 rounded-xl border bg-m3-amberSoft border-m3-amber/40 text-m3-amberText space-y-2.5';
    document.getElementById('teachback-result-icon').textContent = mis ? 'warning' : 'edit_note';
    document.getElementById('teachback-result-title').textContent = mis ? 'Hidden misconception found' : 'Sharpen your rule';
    if (radar.length) {
      // Show where the gaps are even before mastery, so the retry is targeted.
      state.teachBackDone = true;
      radarSummary.textContent = mis
        ? `Misconception Radar: ${mis.title}. ${mis.detail}`.trim()
        : 'Misconception Radar: amber steps on the Storyboard need another look. Refine your sentence and retry.';
      radarSummary.classList.remove('hidden');
      document.getElementById('radar-status-pill').classList.remove('hidden');
    }
  }
  if (state.teachBackDone) {
    renderStoryboard();
    await renderDynamicMermaid();
  }
}

function retryTeachBack() {
  document.getElementById('teachback-result').classList.add('hidden');
  document.getElementById('teachback-input').focus();
}

function improveExplanationInPromptLab() {
  const summary = document.getElementById('teachback-input').value.trim() || state.analysis?.topic_title || '';
  state.promptLab.idea = `Turn my explanation into a clearer guide: "${summary}"`;
  openPromptLab();
}
