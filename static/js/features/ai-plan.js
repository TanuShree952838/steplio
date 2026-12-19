/* "How AI approached this": a collapsible panel under a lesson or a Prompt Lab upgrade.
   Shows the plan (steps), the key trade-off and a two-sentence pitch the learner can say out loud.
   The text is written by the model alongside the lesson (it is a design summary, not a log of its reasoning),
   cleaned by the server, and put on the page through escapeHtml. Toggle: data-action="toggleAiPlan". */
const AI_PLAN_HOSTS = { lesson: 'ai-plan-card', prompt: 'pl-ai-plan' };

function aiPlanFor(which) {
  const p = which === 'prompt' ? state.promptLab && state.promptLab.result && state.promptLab.result.ai_plan : state.analysis && state.analysis.ai_plan;
  return p && Array.isArray(p.steps) && p.steps.length >= 2 && p.pitch_30s ? p : null;
}

function renderAiPlan(which) {
  const host = document.getElementById(AI_PLAN_HOSTS[which]);
  if (!host) return;
  const plan = aiPlanFor(which);
  host.classList.toggle('hidden', !plan);
  if (!plan) { host.innerHTML = ''; return; }
  const open = Boolean(state.aiPlanOpen[which]);
  const pid = `ai-plan-body-${which}`;
  const noun = which === 'prompt' ? 'upgrade' : 'lesson';
  host.innerHTML = `<div class="rounded-2xl border border-m3-border bg-m3-surface shadow-m3-sm">
    <button type="button" id="ai-plan-toggle-${which}" data-action="toggleAiPlan" data-args='["${which}"]' aria-expanded="${open}" aria-controls="${pid}" class="w-full flex items-center gap-3 px-4 py-3 text-left rounded-2xl hover:bg-m3-bg/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-m3-blue">
      <span class="w-8 h-8 rounded-xl bg-m3-purple/10 text-m3-purple inline-flex items-center justify-center shrink-0"><span class="material-symbols-outlined text-[18px]" aria-hidden="true">psychology</span></span>
      <span class="flex-1 min-w-0"><span class="block font-display text-sm font-bold text-m3-text">How AI approached this</span><span class="block text-[11px] text-m3-muted">The plan, the trade-off and a 30-second pitch you can say yourself</span></span>
      <span class="material-symbols-outlined text-m3-muted transition-transform ${open ? 'rotate-180' : ''}" aria-hidden="true">expand_more</span>
    </button>
    <div id="${pid}" class="${open ? '' : 'hidden'} px-4 pb-4 space-y-4" role="region" aria-label="How AI approached this ${noun}">
      <section><p class="text-[11px] font-bold uppercase tracking-wide text-m3-blue mb-1.5">1 · Plan</p>
        <ol class="space-y-1.5 text-sm text-m3-text" data-ai-plan="steps">${plan.steps.map((s, i) => `<li class="flex gap-2.5"><span class="w-5 h-5 rounded-full bg-m3-blueSoft text-m3-blue text-[11px] font-bold inline-flex items-center justify-center shrink-0 mt-0.5">${i + 1}</span><span>${escapeHtml(s)}</span></li>`).join('')}</ol></section>
      ${plan.tradeoff ? `<section><p class="text-[11px] font-bold uppercase tracking-wide text-m3-amberText mb-1.5">2 · Key trade-off</p><p class="text-sm text-m3-text leading-relaxed p-3 rounded-xl bg-m3-amberSoft/70 border border-m3-amber/30" data-ai-plan="tradeoff">${escapeHtml(plan.tradeoff)}</p></section>` : ''}
      <section><p class="text-[11px] font-bold uppercase tracking-wide text-m3-green mb-1.5">3 · Explain it yourself (30 seconds)</p>
        <blockquote class="text-sm text-m3-text leading-relaxed p-3 rounded-xl bg-m3-greenSoft/70 border border-m3-green/25 italic" data-ai-plan="pitch">“${escapeHtml(plan.pitch_30s)}”</blockquote>
        <div class="mt-2" data-ai-plan-listen></div></section>
      <p class="text-[11px] text-m3-muted">Written by the AI with the ${noun}. It summarises the design; it is not a record of the model's inner reasoning. Check anything that matters.</p>
    </div></div>`;
  const slot = host.querySelector('[data-ai-plan-listen]');
  if (slot && window.StepcheckTTS) slot.appendChild(StepcheckTTS.listenButton(plan.pitch_30s, 'Hear the pitch'));
}

function renderAiPlans() { renderAiPlan('lesson'); renderAiPlan('prompt'); }

function toggleAiPlan(which) {
  if (!AI_PLAN_HOSTS[which]) return;
  state.aiPlanOpen[which] = !state.aiPlanOpen[which];
  renderAiPlan(which);
  const b = document.getElementById(`ai-plan-toggle-${which}`);
  if (b) b.focus({ preventScroll: true });
}
