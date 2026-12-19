/* Prompt Lab studio: garbage to gold prompts. */
// -----------------------------------------------------------------------
// 11. PROMPT LAB STUDIO
// -----------------------------------------------------------------------
const PL_ROLES = ['Cyber Safety Advisor', 'Patient Teacher', 'Principal Engineer', 'Product Manager', 'Custom'];
const PL_DEPTHS = ['Beginner', 'Task-Ready', 'Pro'];
const PL_FORMATS = ['Visual Steps', 'Checklist', 'Table', 'JSON Schema', 'Mermaid Flowchart', 'Email/Message'];
const PL_TONES = ['Simple English', 'Hinglish', 'Professional', 'Step-by-Step Coach'];
const PL_GUARDRAILS = ['Ask before guessing', 'No hallucinations / say "I don\'t know"', 'Give examples', 'No fluff'];
const PL_TEMPLATES = {
  scam: { idea: 'Check if a suspicious WhatsApp/SMS message or call is a fraud', role: 'Cyber Safety Advisor', depth: 'Beginner', format: 'Visual Steps', tone: 'Simple English', guardrails: ['Ask before guessing', 'No hallucinations / say "I don\'t know"', 'Give examples'] },
  life: { idea: 'Plan a ₹30,000 monthly budget and saving steps', role: 'Patient Teacher', depth: 'Task-Ready', format: 'Checklist', tone: 'Hinglish', guardrails: ['Ask before guessing', 'Give examples', 'No fluff'] },
  student: { idea: 'Explain quadratic inequalities with a diagram and check my steps', role: 'Patient Teacher', depth: 'Beginner', format: 'Mermaid Flowchart', tone: 'Step-by-Step Coach', guardrails: ['Ask before guessing', 'Give examples'] },
  pro: { idea: 'Debug p99 latency spikes in a RAG + tool-calling agent', role: 'Principal Engineer', depth: 'Pro', format: 'Table', tone: 'Professional', guardrails: ['No hallucinations / say "I don\'t know"', 'No fluff'] },
};

function openPromptLab() {
  hideError();
  hideAllMainViews();
  updateTopNav('prompt');
  document.getElementById('prompt-lab-view').classList.remove('hidden');
  renderPromptLabControls();
  if (!state.promptLab.result) handleUpgradePrompt();
  else renderPromptLabResult();
}

function applyPromptTemplate(k) {
  const t = PL_TEMPLATES[k];
  if (!t) return;
  Object.assign(state.promptLab, { ...t, customRole: '', guardrails: [...t.guardrails] });
  renderPromptLabControls();
  handleUpgradePrompt();
}

function renderPromptLabControls() {
  const pl = state.promptLab;
  document.getElementById('pl-idea-input').value = pl.idea;
  const customIn = document.getElementById('pl-custom-role-input');
  customIn.classList.toggle('hidden', pl.role !== 'Custom');
  customIn.value = pl.customRole || '';

  renderPills('pl-role-pills', PL_ROLES, pl.role, (v) => { state.promptLab.role = v; renderPromptLabControls(); });
  renderPills('pl-depth-pills', PL_DEPTHS, pl.depth, (v) => { state.promptLab.depth = v; renderPromptLabControls(); });
  renderPills('pl-format-pills', PL_FORMATS, pl.format, (v) => { state.promptLab.format = v; renderPromptLabControls(); });
  renderPills('pl-tone-pills', PL_TONES, pl.tone, (v) => { state.promptLab.tone = v; renderPromptLabControls(); });

  const gw = document.getElementById('pl-guardrail-pills');
  gw.innerHTML = '';
  PL_GUARDRAILS.forEach((g) => {
    const on = pl.guardrails.includes(g);
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = `${on ? '✓ ' : ''}${g}`;
    b.onclick = () => {
      const i = state.promptLab.guardrails.indexOf(g);
      if (i >= 0) state.promptLab.guardrails.splice(i, 1);
      else state.promptLab.guardrails.push(g);
      renderPromptLabControls();
    };
    b.className = on
      ? 'px-3 py-1 rounded-full text-xs font-semibold bg-m3-greenSoft text-m3-green border border-m3-green/30'
      : 'px-3 py-1 rounded-full text-xs font-medium bg-m3-bg text-m3-muted border border-m3-border';
    gw.appendChild(b);
  });
}

function renderPills(id, list, cur, cb) {
  const w = document.getElementById(id);
  w.innerHTML = '';
  list.forEach((item) => {
    const on = item === cur;
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = item;
    b.onclick = () => cb(item);
    b.className = on
      ? 'px-3 py-1 rounded-full text-xs font-semibold bg-m3-blueSoft text-m3-blue border border-m3-blue/30'
      : 'px-3 py-1 rounded-full text-xs font-medium bg-m3-bg text-m3-muted border border-m3-border';
    w.appendChild(b);
  });
}

const PL_TAG_COLORS = {
  ROLE: 'text-m3-blue bg-m3-blueSoft',
  TASK: 'text-m3-green bg-m3-greenSoft',
  CONTEXT: 'text-m3-amberText bg-m3-amberSoft',
  CONSTRAINTS: 'text-m3-red bg-m3-redSoft',
  'OUTPUT FORMAT': 'text-[#7627BB] bg-[#F3E8FD]',
  EXAMPLES: 'text-m3-muted bg-m3-bg',
};

function showPlMessage(kind, message, payload) {
  const box = document.getElementById('pl-error');
  box.className = `p-3.5 rounded-xl text-xs space-y-2 ${kind === 'error' ? 'bg-m3-amberSoft border border-m3-amber/40 text-m3-text' : 'bg-m3-blueSoft border border-m3-blue/25 text-m3-text'}`;
  box.innerHTML = '';
  const p = document.createElement('p');
  p.textContent = message;
  const row = document.createElement('div');
  row.className = 'flex flex-wrap gap-2';
  const mk = (label, primary, fn) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = primary ? 'px-3 py-1 rounded-full bg-m3-blue text-white font-semibold' : 'px-3 py-1 rounded-full bg-m3-surface border border-m3-border font-medium hover:border-m3-blue';
    b.textContent = label;
    b.onclick = fn;
    return b;
  };
  row.appendChild(mk('Try again', true, handleUpgradePrompt));
  if (kind === 'error' && payload) {
    row.appendChild(mk('Use offline version', false, () => {
      state.promptLab.result = buildMockPromptUpgrade(payload);
      renderPromptLabResult();
      showPlMessage('info', 'This is an offline estimate written by a template, not by the AI. Try again later for the real upgrade.', payload);
    }));
  }
  box.append(p, row);
}

async function handleUpgradePrompt() {
  const pl = state.promptLab;
  const idea = (document.getElementById('pl-idea-input').value || pl.idea).trim();
  if (!idea) { showError('Enter a rough idea', 'Type an idea or click a template.'); return; }
  pl.idea = idea;
  const role = pl.role === 'Custom' ? (pl.customRole.trim() || 'Domain Specialist') : pl.role;
  const payload = { idea, role, depth: pl.depth, format: pl.format, tone: pl.tone, guardrails: pl.guardrails };
  const btn = document.getElementById('pl-upgrade-btn');
  document.getElementById('pl-error').classList.add('hidden');
  btn.disabled = true;
  try {
    state.promptLab.result = await API.promptLab(payload);
    renderPromptLabResult();
  } catch (err) {
    console.warn('prompt lab failed:', err && err.message);
    showPlMessage('error', err.userMessage || 'The upgrade did not finish. Please try again in a moment.', payload);
  } finally {
    btn.disabled = false;
  }
}

function buildMockPromptUpgrade(p) {
  const raw = p.idea.trim();
  const words = raw.split(/\s+/).filter(Boolean).length;
  const garbageScore = Math.min(44, Math.max(18, 16 + words * 2));
  const goldScore = Math.min(99, 76 + p.guardrails.length * 5 + 4);
  const weaknesses = ['Missing role', 'No output format', 'No guardrails'];
  if (words < 12) weaknesses.push('Too vague — model guesses');

  const fmt = {
    'Visual Steps': 'Numbered steps tagged [Trick], [Red Flag], [Safe Action], [Concept].',
    Checklist: 'Ordered checkbox verification list.',
    Table: 'Markdown table: Step | What to Check | Trap | Safe Action.',
    'JSON Schema': 'Strict valid JSON object with typed keys only.',
    'Mermaid Flowchart': 'Valid Mermaid `flowchart TD` with double-quoted labels + 3 takeaways.',
    'Email/Message': 'Concise message with Subject, 3 bullets, and clear next step.',
  };

  const sections = [
    { tag: '[ROLE]', color: 'text-m3-blue bg-m3-blueSoft', body: `Act as an experienced ${p.role} coaching a ${p.depth}-level learner.` },
    { tag: '[TASK]', color: 'text-m3-green bg-m3-greenSoft', body: `Help me solve and understand: "${raw}".` },
    { tag: '[CONTEXT]', color: 'text-m3-amberText bg-m3-amberSoft', body: `Tone: ${p.tone}. Keep depth calibrated to ${p.depth}.` },
    { tag: '[CONSTRAINTS]', color: 'text-m3-red bg-m3-redSoft', body: (p.guardrails.length ? p.guardrails.map((g) => `- ${g}`).join('\n') : '- Stay grounded and concise.') },
    { tag: '[OUTPUT FORMAT]', color: 'text-[#7627BB] bg-[#F3E8FD]', body: fmt[p.format] || 'Clear structured steps.' },
  ];
  return {
    garbage_prompt: raw,
    garbage_score: garbageScore,
    gold_score: goldScore,
    weaknesses,
    sections,
    gold_prompt: sections.map((s) => `${s.tag}\n${s.body}`).join('\n\n'),
    ai_plan: {
      steps: ['Name the weak spots in your rough idea (no role, no format, no limits).', `Give the AI a role (${p.role}) so it answers from one point of view.`, 'State the task and the context in separate, labelled sections.', `Fix the output (${p.format}) and add guardrails so the answer is easy to check.`],
      tradeoff: 'A labelled, sectioned prompt is longer than a one-liner, but each section can be checked and reused. A loose one-liner is quicker to write and far less predictable.',
      pitch_30s: 'I turned a vague request into labelled sections: who the AI is, what to do, the limits and the format. That makes the answer predictable, and I can change one section without rewriting everything.',
    },
  };
}

function renderPromptLabResult() {
  const r = state.promptLab.result;
  if (!r) return;
  renderAiPlan('prompt');
  document.getElementById('pl-score-before').textContent = `${r.garbage_score}/100`;
  document.getElementById('pl-score-after').textContent = `${r.gold_score}/100`;
  document.getElementById('pl-score-bar').style.width = `${r.gold_score}%`;
  document.getElementById('pl-score-summary').textContent = `+${r.gold_score - r.garbage_score} pts from adding Role, ${state.promptLab.format}, and ${state.promptLab.guardrails.length} guardrails.`;
  document.getElementById('pl-garbage-text').textContent = `"${r.garbage_prompt}"`;

  const tags = document.getElementById('pl-weakness-tags');
  tags.innerHTML = '';
  r.weaknesses.forEach((w) => {
    const s = document.createElement('span');
    s.className = 'px-2 py-0.5 rounded-full text-[11px] bg-m3-redSoft text-m3-red';
    s.textContent = `✕ ${w}`;
    tags.appendChild(s);
  });

  const gold = document.getElementById('pl-gold-rendered');
  gold.innerHTML = '';
  r.sections.forEach((sec) => {
    const d = document.createElement('div');
    d.innerHTML = `<span class="inline-block px-2 py-0.5 rounded text-[10px] font-bold ${sec.color || PL_TAG_COLORS[String(sec.tag).replace(/[\[\]]/g, '')] || PL_TAG_COLORS.EXAMPLES}">${escapeHtml(sec.tag)}</span><p class="text-m3-text whitespace-pre-line mt-1">${escapeHtml(sec.body)}</p>`;
    gold.appendChild(d);
  });
}

async function copyGoldPrompt() {
  const txt = state.promptLab.result?.gold_prompt || '';
  if (!txt) return;
  try {
    await navigator.clipboard.writeText(txt);
    document.getElementById('pl-copy-label').textContent = 'Copied!';
    setTimeout(() => { document.getElementById('pl-copy-label').textContent = 'Copy Gold Prompt'; }, 1600);
  } catch (_e) {
    document.getElementById('pl-copy-label').textContent = 'Copy blocked: select the text instead';
    setTimeout(() => { document.getElementById('pl-copy-label').textContent = 'Copy Gold Prompt'; }, 2500);
  }
}

function learnWhyInHome() {
  const idea = (state.promptLab.idea || '').trim();
  goHome(false);
  setDepth(state.promptLab.depth === 'Pro' ? 'pro' : state.promptLab.depth === 'Task-Ready' ? 'task_ready' : 'beginner');
  document.getElementById('topic-input').value = idea;
  document.getElementById('topic-input').focus();
}
