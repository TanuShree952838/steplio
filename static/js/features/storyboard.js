/* Storyboard (fog of war, misconception radar) and the Mermaid flowchart. */
// -----------------------------------------------------------------------
// 9. STORYBOARD (FOG-OF-WAR + MISCONCEPTION RADAR) & MERMAID FLOWCHART
// -----------------------------------------------------------------------
function renderStoryboard() {
  const pane = document.getElementById('storyboard-pane');
  const steps = state.analysis?.steps || [];
  pane.innerHTML = '';

  const tagMeta = {
    trick: { label: '🎭 Trick', card: 'bg-[#FFF8F7] border-m3-red/25', pill: 'bg-m3-redSoft text-m3-red' },
    flag: { label: '🚩 Red Flag', card: 'bg-[#FFFDF5] border-m3-amber/35', pill: 'bg-m3-amberSoft text-m3-amberText' },
    safe: { label: '🛡️ Safe Action', card: 'bg-[#F6FCF8] border-m3-green/25', pill: 'bg-m3-greenSoft text-m3-green' },
    concept: { label: '💡 Concept', card: 'bg-[#F6F9FE] border-m3-blue/25', pill: 'bg-m3-blueSoft text-m3-blue' },
  };

  steps.forEach((step, idx) => {
    const isDone = state.completedNodes[idx];
    const isCurrent = idx === state.currentNodeIdx && !isDone;
    const isFogged = idx > state.currentNodeIdx && !isDone;
    const meta = tagMeta[step.tag] || tagMeta.concept;

    // Misconception radar badge after Teach-Back completion
    let radarBadge = '';
    if (state.teachBackDone) {
      const needsReview = state.usedHintOrRetry[idx];
      radarBadge = needsReview
        ? '<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-m3-amberSoft text-m3-amberText border border-m3-amber/35">Radar: Review</span>'
        : '<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-m3-greenSoft text-m3-green border border-m3-green/25">Radar: Strong</span>';
    }

    const card = document.createElement('div');
    if (isFogged) {
      card.className = 'relative rounded-2xl border border-dashed border-m3-border bg-m3-bg/70 p-3.5 overflow-hidden';
      card.innerHTML = `
        <div class="fog-blur flex items-center gap-3 pointer-events-none">
          ${STORYBOARD_SVGS.lightbulb}
          <div>
            <p class="text-xs font-bold text-m3-text">Step ${idx + 1} hidden until unlocked</p>
            <p class="text-xs text-m3-muted">Finish the current step to reveal this card.</p>
          </div>
        </div>
        <div class="absolute inset-0 flex items-center justify-center bg-m3-bg/40">
          <span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-m3-surface border border-m3-border text-m3-muted shadow-sm">
            <span class="material-symbols-outlined text-[14px]">lock</span>
            <span>Step ${idx + 1} · Fogged until Step ${idx} cleared</span>
          </span>
        </div>
      `;
    } else {
      card.className = [
        'rounded-2xl border p-3.5 flex items-start gap-3 transition-all',
        meta.card,
        isCurrent ? 'ring-2 ring-m3-blue/40 shadow-m3-sm' : '',
        state.teachBackDone && state.usedHintOrRetry[idx] ? 'ring-2 ring-m3-amber/50' : '',
      ].join(' ');

      card.innerHTML = `
        ${STORYBOARD_SVGS[step.icon] || STORYBOARD_SVGS.lightbulb}
        <div class="flex-1 min-w-0">
          <div class="flex flex-wrap items-center justify-between gap-1.5 mb-1">
            <div class="flex items-center gap-1.5">
              <span class="px-2 py-0.5 rounded-full text-[11px] font-semibold ${meta.pill}">${meta.label}</span>
              ${radarBadge}
            </div>
            <span class="font-mono text-[11px] font-semibold ${isDone ? 'text-m3-green' : 'text-m3-blue'}">
              Step ${idx + 1}${isDone ? ' ✓' : ' · Active'}
            </span>
          </div>
          <h3 class="font-display text-sm font-bold text-m3-text">${escapeHtml(step.title)}</h3>
          <p class="text-xs text-m3-muted mt-0.5 leading-relaxed">${escapeHtml(step.summary)}</p>
        </div>
      `;
    }

    pane.appendChild(card);
    if (idx < steps.length - 1) {
      const arrow = document.createElement('div');
      arrow.className = 'flex justify-center';
      arrow.innerHTML = '<span class="material-symbols-outlined text-[17px] text-m3-muted/60">arrow_downward</span>';
      pane.appendChild(arrow);
    }
  });
}

// Technical diagram from the backend (already sanitized). Fogged nodes show "Locked";
// nodes are tinted by step state. Returns null when absent so the step chain is used.
function buildTechnicalDiagram() {
  const a = state.analysis;
  const steps = a?.steps || [];
  if (!a?.mermaid_code) return null;
  const owner = new Map();
  steps.forEach((s, i) => (Array.isArray(s.node_ids) ? s.node_ids : []).forEach((id) => owner.set(id, i)));
  if (!owner.size) return null;

  const stateOf = (i) => {
    const done = state.completedNodes[i];
    if (i > state.currentNodeIdx && !done) return 'fog';
    if (state.teachBackDone && state.usedHintOrRetry[i]) return 'review';
    return done ? 'strong' : 'active';
  };
  const nodeLine = /^(\s+)([A-Za-z][A-Za-z0-9]*)(\[\[|\(\[|\(\(|\[|\(|\{)"(.*)"(\]\]|\]\)|\)\)|\]|\)|\})$/;
  const lines = a.mermaid_code.split('\n').map((line) => {
    const m = nodeLine.exec(line);
    if (!m || !owner.has(m[2]) || stateOf(owner.get(m[2])) !== 'fog') return line;
    return `${m[1]}${m[2]}${m[3]}"Locked"${m[5]}`;
  });
  lines.push('    classDef fog fill:#F1F3F4,stroke:#DADCE0,color:#80868B,stroke-dasharray: 4 4');
  lines.push('    classDef active fill:#E8F0FE,stroke:#1A73E8,color:#202124,stroke-width:2px');
  lines.push('    classDef strong fill:#E6F4EA,stroke:#1E8E3E,color:#1E8E3E,stroke-width:2px');
  lines.push('    classDef review fill:#FEF7E0,stroke:#F9AB00,color:#B06000,stroke-width:2px');
  const groups = { fog: [], active: [], strong: [], review: [] };
  owner.forEach((i, id) => groups[stateOf(i)].push(id));
  Object.entries(groups).forEach(([cls, ids]) => { if (ids.length) lines.push(`    class ${ids.join(',')} ${cls}`); });
  return lines.join('\n');
}

function buildMermaidCodeFromState() {
  const technical = buildTechnicalDiagram();
  if (technical) return technical;
  const steps = state.analysis?.steps || [];
  const lines = ['flowchart TD'];
  steps.forEach((s, idx) => {
    const id = `S${idx + 1}`;
    const isDone = state.completedNodes[idx];
    const isFogged = idx > state.currentNodeIdx && !isDone;
    const label = isFogged
      ? `Step ${idx + 1}: Locked`
      : escapeMermaidLabel(`${idx + 1}. ${s.title}`).slice(0, 48);
    lines.push(`    ${id}["${label}"]`);
    if (idx > 0) lines.push(`    S${idx} --> ${id}`);
  });

  // Style nodes for Fog-of-War & Misconception Radar
  lines.push('    classDef fog fill:#F1F3F4,stroke:#DADCE0,color:#80868B,stroke-dasharray: 4 4');
  lines.push('    classDef active fill:#E8F0FE,stroke:#1A73E8,color:#202124,stroke-width:2px');
  lines.push('    classDef strong fill:#E6F4EA,stroke:#1E8E3E,color:#1E8E3E,stroke-width:2px');
  lines.push('    classDef review fill:#FEF7E0,stroke:#F9AB00,color:#B06000,stroke-width:2px');

  steps.forEach((_s, idx) => {
    const id = `S${idx + 1}`;
    const isDone = state.completedNodes[idx];
    const isFogged = idx > state.currentNodeIdx && !isDone;
    if (isFogged) lines.push(`    class ${id} fog`);
    else if (state.teachBackDone && state.usedHintOrRetry[idx]) lines.push(`    class ${id} review`);
    else if (isDone) lines.push(`    class ${id} strong`);
    else lines.push(`    class ${id} active`);
  });

  return lines.join('\n');
}

async function renderDynamicMermaid() {
  const code = buildMermaidCodeFromState();
  const stage = document.getElementById('diagram-stage');
  document.getElementById('mermaid-source-pre').textContent = code;
  stage.innerHTML = '';
  try {
    const { svg } = await mermaid.render(`mermaid-${Date.now()}`, code);
    stage.innerHTML = svg;
  } catch (_e) {
    const pre = document.createElement('pre');
    pre.className = 'p-4 text-xs font-mono text-m3-text whitespace-pre-wrap';
    pre.textContent = code;
    stage.appendChild(pre);
  }
}

function setCanvasView(view) {
  state.canvasView = view;
  const panes = { lesson: 'lesson-pane', storyboard: 'storyboard-pane', mermaid: 'mermaid-pane', deeper: 'deeper-pane' };
  const buttons = { lesson: 'view-lesson-btn', storyboard: 'view-storyboard-btn', mermaid: 'view-mermaid-btn', deeper: 'view-deeper-btn' };
  Object.keys(panes).forEach((k) => {
    document.getElementById(panes[k]).classList.toggle('hidden', k !== view);
    document.getElementById(buttons[k]).className = k === view
      ? 'px-3 py-1 rounded-full text-xs font-semibold bg-m3-surface text-m3-blue shadow-sm'
      : 'px-3 py-1 rounded-full text-xs font-medium text-m3-muted hover:text-m3-text';
  });
  document.getElementById('storyboard-legend').classList.toggle('hidden', view === 'deeper' || view === 'lesson');
  document.getElementById('teachback-card').classList.toggle('hidden', !(state.summaryOpen && view === 'lesson'));
  if (view === 'deeper') ensureResources();
}

function toggleMermaidSource() {
  state.showMermaidRaw = !state.showMermaidRaw;
  document.getElementById('diagram-canvas-wrap').classList.toggle('hidden', state.showMermaidRaw);
  document.getElementById('mermaid-raw-wrap').classList.toggle('hidden', !state.showMermaidRaw);
  document.getElementById('toggle-raw-source-label').textContent = state.showMermaidRaw ? 'Diagram' : 'Code';
}

async function copyMermaidSource() {
  const code = document.getElementById('mermaid-source-pre').textContent || '';
  try {
    await navigator.clipboard.writeText(code);
    document.getElementById('copy-mermaid-label').textContent = 'Copied';
    setTimeout(() => { document.getElementById('copy-mermaid-label').textContent = 'Copy'; }, 1500);
  } catch (_e) {
    document.getElementById('copy-mermaid-label').textContent = 'Copy blocked';
    setTimeout(() => { document.getElementById('copy-mermaid-label').textContent = 'Copy'; }, 1800);
  }
}

function zoomDiagram(delta) {
  state.zoom = Math.min(2.2, Math.max(0.55, +(state.zoom + delta).toFixed(2)));
  document.getElementById('diagram-stage').style.transform = `translate(${state.panX}px, ${state.panY}px) scale(${state.zoom})`;
  document.getElementById('zoom-level-label').textContent = `${Math.round(state.zoom * 100)}%`;
}

function resetDiagramView() {
  state.zoom = 1; state.panX = 0; state.panY = 0;
  zoomDiagram(0);
}

(function setupPan() {
  const vp = document.getElementById('diagram-viewport');
  const st = document.getElementById('diagram-stage');
  let down = false, sx = 0, sy = 0;
  vp.addEventListener('pointerdown', (e) => { down = true; sx = e.clientX - state.panX; sy = e.clientY - state.panY; st.classList.add('is-dragging'); });
  vp.addEventListener('pointermove', (e) => { if (!down) return; state.panX = e.clientX - sx; state.panY = e.clientY - sy; zoomDiagram(0); });
  const up = () => { down = false; st.classList.remove('is-dragging'); };
  vp.addEventListener('pointerup', up);
  vp.addEventListener('pointercancel', up);
})();

// Clarity Banner
function confirmClarity() { state.clarityDismissed = true; document.getElementById('clarity-banner').classList.add('hidden'); }
function toggleClarityEdit(on) {
  document.getElementById('clarity-actions').classList.toggle('hidden', on);
  document.getElementById('clarity-edit-box').classList.toggle('hidden', !on);
  if (on) { const i = document.getElementById('clarity-edit-input'); i.value = state.inputText; i.focus(); }
}
function submitClarityCorrection() {
  const v = document.getElementById('clarity-edit-input').value.trim();
  if (!v) return;
  document.getElementById('topic-input').value = v;
  handleAnalyze(v);
}
