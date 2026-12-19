/* Explore Library page (/library). Free lessons are listed first; paid external links appear only when "Include paid" is on. It is OFF by default and only the user's own click turns it on. */
(function () {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const CATS = [['all', 'All'], ['scam', 'Scam & DPDP'], ['citizen', 'Citizens'], ['student', 'Students'], ['pro', 'Tech & AI'], ['speech', 'English & Kids']];
  const LEVELS = [['all', 'All levels'], ['beginner', 'Beginner'], ['task_ready', 'Task-Ready'], ['pro', 'Pro']];
  const LEVEL_NAME = { beginner: 'Beginner', task_ready: 'Task-Ready', pro: 'Pro' };
  const CAT_ICON = { scam: 'gpp_maybe', citizen: 'account_balance', student: 'school', pro: 'terminal', speech: 'record_voice_over' };
  const CAT_TINT = { scam: 'bg-m3-redSoft text-m3-red', citizen: 'bg-m3-greenSoft text-m3-green', student: 'bg-m3-blueSoft text-m3-blue', pro: 'bg-m3-amberSoft text-m3-amberText', speech: 'bg-m3-blueSoft text-m3-blue' };

  // Paid courses live on other sites. These are search links, not products we sell or endorse.
  const PAID_EXTERNAL = [
    { id: 'x-fraud', category: 'scam', title: 'Cybersecurity and fraud awareness courses', provider: 'Coursera', depth: 'beginner', url: 'https://www.coursera.org/search?query=cybersecurity%20awareness' },
    { id: 'x-prompt', category: 'pro', title: 'Prompt engineering courses', provider: 'Udemy', depth: 'task_ready', url: 'https://www.udemy.com/courses/search/?q=prompt%20engineering' },
    { id: 'x-llm', category: 'pro', title: 'LLM apps and RAG engineering courses', provider: 'Coursera', depth: 'pro', url: 'https://www.coursera.org/search?query=retrieval%20augmented%20generation' },
    { id: 'x-english', category: 'speech', title: 'Spoken English and pronunciation courses', provider: 'Udemy', depth: 'beginner', url: 'https://www.udemy.com/courses/search/?q=spoken%20english%20pronunciation' },
  ];

  // Default ON. Only the toggle's own click changes it: filters, search and "Clear filters" never touch it.
  const f = { q: '', cat: 'all', level: 'all', paid: false };

  function steps(item) { return targetStepCount(item.minutes || 15); }

  function pill(text, cls) {
    const s = document.createElement('span');
    s.className = `px-2 py-0.5 rounded-full text-[10px] font-semibold ${cls}`;
    s.textContent = text;
    return s;
  }

  function badge(category) {
    const wrap = document.createElement('span');
    wrap.className = `w-10 h-10 rounded-2xl inline-flex items-center justify-center shrink-0 ${CAT_TINT[category] || CAT_TINT.student}`;
    wrap.innerHTML = `<span class="material-symbols-outlined text-[22px]" aria-hidden="true">${CAT_ICON[category] || 'school'}</span>`;
    return wrap;
  }

  function card(item, external) {
    const el = document.createElement(external ? 'a' : 'button');
    el.className = 'text-left bg-m3-surface border border-m3-border hover:border-m3-blue hover:shadow-m3-md rounded-3xl p-4 flex flex-col gap-3 shadow-m3-sm transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-m3-blue';
    if (external) { el.href = item.url; el.target = '_blank'; el.rel = 'noopener noreferrer'; } else { el.type = 'button'; el.onclick = () => startItem(item); }

    const top = document.createElement('div');
    top.className = 'flex items-start justify-between gap-2';
    top.appendChild(badge(item.category));
    top.appendChild(external ? pill('Paid', 'bg-m3-amberSoft text-m3-amberText') : pill('Free', 'bg-m3-greenSoft text-m3-green'));

    const title = document.createElement('h3');
    title.className = 'font-display text-sm font-bold text-m3-text leading-snug';
    title.textContent = item.title;
    const blurb = document.createElement('p');
    blurb.className = 'text-xs text-m3-muted leading-relaxed flex-1';
    blurb.textContent = external ? `On ${item.provider}. Opens a search in a new tab.` : item.outcome;

    const meta = document.createElement('div');
    meta.className = 'flex flex-wrap items-center gap-1.5';
    meta.appendChild(pill(LEVEL_NAME[item.depth] || 'Beginner', 'bg-m3-bg border border-m3-border text-m3-muted'));
    if (!external) {
      meta.appendChild(pill(`${item.minutes} min`, 'bg-m3-bg border border-m3-border text-m3-muted'));
      meta.appendChild(pill(`${steps(item)} steps`, 'bg-m3-bg border border-m3-border text-m3-muted'));
    } else {
      meta.appendChild(pill('Self-paced', 'bg-m3-bg border border-m3-border text-m3-muted'));
    }
    el.append(top, title, blurb, meta);
    return el;
  }

  function matches(item) {
    const q = f.q.trim().toLowerCase();
    const text = `${item.title} ${item.outcome || ''} ${item.categoryLabel || ''} ${item.provider || ''}`.toLowerCase();
    return (f.cat === 'all' || item.category === f.cat) && (f.level === 'all' || item.depth === f.level) && (!q || text.includes(q));
  }

  function renderChips() {
    const mk = (host, list, key, cls) => {
      host.innerHTML = '';
      list.forEach(([val, label]) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.setAttribute('aria-pressed', String(f[key] === val));
        b.className = `${f[key] === val ? '' : cls} px-3 py-1 rounded-full text-xs whitespace-nowrap transition-all ${f[key] === val ? 'font-semibold bg-m3-blue text-white' : 'font-medium text-m3-muted hover:text-m3-text'}`;
        b.textContent = label;
        b.onclick = () => { f[key] = val; render(); };      // changing a filter never touches f.paid
        host.appendChild(b);
      });
    };
    mk($('lib-cats'), CATS, 'cat', 'border border-m3-border bg-m3-surface');
    mk($('lib-levels'), LEVELS, 'level', '');
  }

  function render() {
    renderChips();
    const sw = $('lib-paid-toggle');
    sw.setAttribute('aria-checked', String(f.paid));
    sw.className = `relative w-10 h-6 rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-m3-blue ${f.paid ? 'bg-m3-blue' : 'bg-m3-border'}`;
    $('lib-paid-knob').style.transform = f.paid ? 'translateX(16px)' : 'translateX(0)';

    const free = LIBRARY_CATALOG.filter(matches);
    const paid = f.paid ? PAID_EXTERNAL.filter(matches) : [];
    const grid = $('lib-grid');
    grid.innerHTML = '';
    free.forEach((it) => grid.appendChild(card(it, false)));
    const pg = $('lib-paid-grid');
    pg.innerHTML = '';
    paid.forEach((it) => pg.appendChild(card(it, true)));
    $('lib-paid-section').classList.toggle('hidden', !paid.length);

    const total = free.length + paid.length;
    $('lib-count').textContent = `${free.length} free lesson${free.length === 1 ? '' : 's'}${f.paid ? ` · ${paid.length} paid link${paid.length === 1 ? '' : 's'}` : ''}`;
    $('lib-empty').classList.toggle('hidden', total > 0);
  }

  function startItem(item) {
    if (item.opensPromptLab) { StepcheckRouter.navigate('/prompt-lab'); return; }
    StepcheckRouter.navigate('/');
    setDuration(item.minutes || 15);
    setDepth(item.depth || 'beginner');
    $('topic-input').value = item.prompt;
    $('topic-input').focus();
  }

  function show() {
    ['home-view', 'loading-skeleton', 'workspace-section', 'prompt-lab-view', 'english-coach-view', 'baby-speech-view', 'analyze-error-view', 'about-view', 'history-view']
      .forEach((id) => $(id)?.classList.add('hidden'));
    $('library-view').classList.remove('hidden');
    render();
  }

  $('lib-search').addEventListener('input', (e) => { f.q = e.target.value; render(); });
  $('lib-paid-toggle').addEventListener('click', () => { f.paid = !f.paid; render(); });
  $('lib-clear').addEventListener('click', () => { f.q = ''; f.cat = 'all'; f.level = 'all'; $('lib-search').value = ''; render(); });

  StepcheckRouter.register('/library', show);
  window.StepcheckLibrary = { state: f, PAID_EXTERNAL };
})();
