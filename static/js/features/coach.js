/* Step coach: per-step checks, hints, micro-drills and teach-back. */
// -----------------------------------------------------------------------
// 10. STEP COACH & TEACH-BACK
// -----------------------------------------------------------------------
function renderMilestones() {
  const container = document.getElementById('milestones-container');
  const steps = state.analysis?.steps || [];
  container.innerHTML = '';

  steps.forEach((step, idx) => {
    const isDone = state.completedNodes[idx];
    const isActive = idx === state.currentNodeIdx && !isDone;
    const card = document.createElement('div');

    card.className = isActive
      ? 'rounded-2xl border border-m3-blue bg-m3-surface shadow-m3-md'
      : isDone
      ? 'rounded-2xl border border-m3-green/35 bg-m3-surface'
      : 'rounded-2xl border border-m3-border bg-m3-surface opacity-60';

    const header = `
      <div class="px-4 py-3 flex items-center justify-between gap-2">
        <div class="flex items-center gap-2.5 min-w-0">
          ${
            isDone
              ? '<span class="w-6 h-6 rounded-full bg-m3-greenSoft text-m3-green inline-flex items-center justify-center shrink-0"><span class="material-symbols-outlined icon-filled text-[16px]">check_circle</span></span>'
              : isActive
              ? `<span class="w-6 h-6 rounded-full bg-m3-blue text-white font-mono text-xs font-bold inline-flex items-center justify-center shrink-0">${idx + 1}</span>`
              : '<span class="w-6 h-6 rounded-full bg-m3-bg border border-m3-border text-m3-muted inline-flex items-center justify-center shrink-0"><span class="material-symbols-outlined text-[14px]">lock</span></span>'
          }
          <h3 class="font-display text-xs sm:text-sm font-bold text-m3-text truncate">${escapeHtml(step.title)}</h3>
        </div>
      </div>
    `;

    if (!isActive) {
      card.innerHTML = header;
      container.appendChild(card);
      return;
    }

    const hintBox = state.hintsShown[idx]
      ? `<div class="p-3 rounded-xl bg-m3-amberSoft border border-m3-amber/35 text-xs text-m3-text"><strong class="text-m3-amberText">Hint:</strong> ${escapeHtml(state.hintsShown[idx])}</div>`
      : '';

    const fb = state.stepFeedback[idx];
    const fbBox = fb
      ? `<div class="p-2.5 rounded-xl text-xs ${fb.passed ? 'bg-m3-greenSoft text-m3-green' : 'bg-m3-redSoft text-m3-red'}">${escapeHtml(fb.message)}</div>`
      : '';

    const drill = step.drill;
    const drillBox = state.microDrillVisible[idx] && drill
      ? `
        <div class="p-3 rounded-xl bg-m3-blueSoft/60 border border-m3-blue/25 space-y-2">
          <p class="text-[11px] font-bold uppercase text-m3-blue">⚡ 30-Sec Quick Check</p>
          <p class="text-xs font-medium text-m3-text">${escapeHtml(drill.q)}</p>
          <div class="space-y-1.5">
            ${drill.opts.map((o, oi) => `<button type="button" data-action="answerMicroDrill" data-args="[${idx},${oi}]" class="w-full text-left px-3 py-1.5 rounded-lg text-xs bg-m3-surface border border-m3-border hover:border-m3-blue">${escapeHtml(o.l)}</button>`).join('')}
          </div>
          <div id="drill-fb-${idx}" class="hidden text-xs"></div>
        </div>
      `
      : '';

    card.innerHTML = `
      ${header}
      <div class="px-4 pb-4 pt-2 border-t border-m3-border/70 space-y-3">
        <p class="text-xs text-m3-muted"><strong class="text-m3-text">Goal:</strong> ${escapeHtml(step.goal)}</p>
        <textarea
          rows="3"
          maxlength="1000"
          data-on-input="setAttempt" data-args="[${idx}]"
          placeholder="Write your attempt or reasoning..."
          class="w-full px-3 py-2 rounded-xl text-xs sm:text-sm bg-m3-bg border border-m3-border focus:outline-none focus:border-m3-blue focus:bg-m3-surface resize-none"
        >${escapeHtml(state.attempts[idx] || '')}</textarea>
        ${hintBox}
        ${fbBox}
        ${drillBox}
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-1.5">
            <button type="button" data-action="handleHint" data-args="[${idx}]" class="px-3 py-1.5 rounded-full text-xs font-medium bg-m3-bg border border-m3-border hover:bg-m3-amberSoft hover:text-m3-amberText">💡 Hint</button>
            ${drill && !state.microDrillVisible[idx] ? `<button type="button" data-action="showMicroDrill" data-args="[${idx}]" class="px-3 py-1.5 rounded-full text-xs font-medium bg-m3-blueSoft/70 text-m3-blue">⚡ 30s Check</button>` : ''}
          </div>
          <button type="button" data-action="handleCheckStep" data-args="[${idx}]" class="px-4 py-1.5 rounded-full text-xs font-semibold bg-m3-blue text-white hover:bg-m3-blueHover">Check step</button>
        </div>
      </div>
    `;
    container.appendChild(card);
  });
}

async function handleHint(idx) {
  const step = state.analysis?.steps?.[idx];
  if (!step) return;
  state.usedHintOrRetry[idx] = true;
  try {
    const res = await API.checkStep({ ...stepContext(step), attempt: state.attempts[idx] || '', request_hint: true });
    state.hintsShown[idx] = res.hint || step.hint || '';
    renderMilestones();
  } catch (err) {
    showError('Hint unavailable', err.userMessage || 'Could not fetch a hint right now. Please try again.');
  }
}

async function handleCheckStep(idx) {
  const step = state.analysis?.steps?.[idx];
  if (!step) return;
  const attempt = (state.attempts[idx] || '').trim();
  if (!attempt) {
    state.stepFeedback[idx] = { passed: false, message: 'Write a quick attempt first, or tap 30s Check.' };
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
    state.stepFeedback[idx] = { passed: true, message: res.feedback };
    if (idx + 1 < state.analysis.steps.length) {
      state.currentNodeIdx = idx + 1;
    } else {
      document.getElementById('teachback-prompt-text').textContent = state.analysis.teach_back_prompt;
      document.getElementById('teachback-card').classList.remove('hidden');
    }
  } else {
    state.failCounts[idx] += 1;
    state.usedHintOrRetry[idx] = true;
    if (res.needs_micro_drill || state.failCounts[idx] >= 2) state.microDrillVisible[idx] = true;
    state.stepFeedback[idx] = { passed: false, message: res.feedback };
  }

  renderStoryboard();
  await renderDynamicMermaid();
  renderMilestones();
  updateProgress();
}

function answerMicroDrill(idx, optIdx) {
  const drill = state.analysis?.steps?.[idx]?.drill;
  const fb = document.getElementById(`drill-fb-${idx}`);
  if (!drill || !fb) return;
  const o = drill.opts[optIdx];
  fb.classList.remove('hidden');
  if (o.ok) {
    fb.className = 'text-xs text-m3-green font-medium';
    fb.textContent = `✓ ${drill.exp} Summarize that above and click Check step.`;
  } else {
    state.usedHintOrRetry[idx] = true;
    fb.className = 'text-xs text-m3-red';
    fb.textContent = 'Not quite—try the safer choice.';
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
