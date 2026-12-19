/* Go Deeper: curated live resources (Gemini with Google Search grounding). */
// -----------------------------------------------------------------------
// GO DEEPER: curated live resources (backend uses Gemini + Google Search grounding)
// -----------------------------------------------------------------------
const resState = { items: [], html: '', loading: false, error: '', fetchedPaid: false, format: 'all', free: true, autoPaid: false, topic: '', mock: false };
const RES_FORMATS = [
  ['all', 'All'], ['youtube', '🎥 Watch (YouTube)'], ['article', '📄 Read (Free Articles / Docs)'],
  ['book', '📚 Books'], ['course', '🎓 Paid Courses'],
];
const RES_META = {
  youtube: { icon: 'smart_display', label: 'YouTube' },
  article: { icon: 'article', label: 'Article' },
  book: { icon: 'menu_book', label: 'Book' },
  course: { icon: 'school', label: 'Course' },
};

function resetResources() {
  Object.assign(resState, { items: [], html: '', loading: false, error: '', fetchedPaid: false, format: 'all', free: true, topic: '', mock: false });   // autoPaid is a preference and survives
}

// Only http(s) URLs may become links (the server already enforces https).
function safeHref(u) {
  try {
    const p = new URL(String(u));
    return p.protocol === 'https:' || p.protocol === 'http:' ? p.href : '#';
  } catch (_e) { return '#'; }
}

function visibleResources() {
  return resState.items.filter((r) => (resState.format === 'all' || r.type === resState.format) && (!resState.free || !r.is_paid));
}

// One billed search per topic: cost/format filters work on what we already have, and a new
// request is made only when something genuinely missing is asked for.
async function ensureResources() {
  const topic = state.analysis?.topic_title || '';
  if (resState.topic !== topic) resetResources();
  resState.topic = topic;
  if (!resState.items.length && !resState.loading && !resState.error) await fetchResources('all');
  else renderResources();
}

async function fetchResources(format) {
  if (resState.loading) return;
  resState.loading = true; resState.error = '';
  renderResources();
  const wantPaid = !resState.free;
  try {
    const res = await API.resources({
      topic: resState.topic,
      audience: DEPTH_TO_AUDIENCE[state.depthLevel] || 'citizen',
      depth_level: state.depthLevel,
      duration_minutes: state.durationMinutes,
      preferred_format: format,
      include_paid: wantPaid,
    });
    const known = new Set(resState.items.map((r) => r.url));
    (res.resources || []).forEach((r) => { if (!known.has(r.url)) resState.items.push(r); });
    resState.html = res.search_suggestions_html || resState.html;
    resState.fetchedPaid = resState.fetchedPaid || wantPaid;
    resState.mock = Boolean(res.mock);
  } catch (err) {
    resState.error = err.userMessage || 'Could not load resources right now.';
  } finally {
    resState.loading = false;
  }
  renderResources();
}

function setResourceFormat(fmt) {
  resState.format = fmt;
  if (fmt === 'course' && resState.free && resState.autoPaid) { resState.free = false; }   // courses are mostly paid
  if (!resState.free && !resState.fetchedPaid && resState.items.length) { fetchResources('all'); return; }
  renderResources();
}

function setAutoPaid(on) { resState.autoPaid = on; }

function setResourceCost(free) {
  resState.free = free;
  if (!free && !resState.fetchedPaid && resState.items.length) { fetchResources('all'); return; }
  renderResources();
}

function resourceRow(r) {
  const meta = RES_META[r.type] || RES_META.article;
  const href = safeHref(r.url);
  const row = document.createElement('div');
  row.className = 'flex items-start gap-3 p-3 rounded-xl border border-m3-border bg-m3-surface hover:border-m3-blue/40 transition-colors';

  const badge = document.createElement('div');
  badge.className = 'shrink-0 w-14 flex flex-col items-center gap-0.5 text-m3-blue';
  badge.innerHTML = `<span class="w-9 h-9 rounded-full bg-m3-blueSoft inline-flex items-center justify-center"><span class="material-symbols-outlined text-[20px]">${meta.icon}</span></span><span class="text-[10px] font-semibold">${meta.label}</span>`;

  const body = document.createElement('div');
  body.className = 'flex-1 min-w-0';
  const head = document.createElement('div');
  head.className = 'flex flex-wrap items-center gap-2';
  const title = document.createElement('a');
  title.href = href; title.target = '_blank'; title.rel = 'noopener noreferrer';
  title.className = 'text-sm font-semibold text-m3-text hover:text-m3-blue hover:underline underline-offset-2';
  title.textContent = r.title;
  const pill = document.createElement('span');
  pill.className = `px-2 py-0.5 rounded-full text-[10px] font-bold ${r.is_paid ? 'bg-m3-amberSoft text-m3-amberText' : 'bg-m3-greenSoft text-m3-green'}`;
  pill.textContent = r.is_paid ? 'Paid' : 'Free';
  head.append(title, pill);
  const src = document.createElement('p');
  src.className = 'text-[11px] text-m3-muted mt-0.5';
  src.textContent = r.source || '';
  const why = document.createElement('p');
  why.className = 'text-xs text-m3-text mt-1 leading-snug';
  why.textContent = r.why_it_fits || '';
  body.append(head, src, why);

  const open = document.createElement('a');
  open.href = href; open.target = '_blank'; open.rel = 'noopener noreferrer';
  open.className = 'shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-semibold bg-m3-blue text-white hover:bg-m3-blueHover';
  open.innerHTML = 'Open <span class="material-symbols-outlined text-[14px]">open_in_new</span>';
  row.append(badge, body, open);
  return row;
}

function renderResources() {
  const depthName = { beginner: 'Beginner', task_ready: 'Task-Ready', pro: 'Pro' }[state.depthLevel] || '';
  document.getElementById('deeper-tuned').textContent = `Tuned for ${state.durationMinutes} min · ${depthName}`;
  document.getElementById('res-free-btn').className = `px-3 py-1 rounded-full text-xs transition-all ${resState.free ? 'font-semibold bg-m3-surface text-m3-green shadow-sm' : 'font-medium text-m3-muted'}`;
  document.getElementById('res-paid-btn').className = `px-3 py-1 rounded-full text-xs transition-all ${!resState.free ? 'font-semibold bg-m3-surface text-m3-amberText shadow-sm' : 'font-medium text-m3-muted'}`;

  const bar = document.getElementById('res-format-bar');
  bar.innerHTML = '';
  RES_FORMATS.forEach(([key, label]) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('aria-pressed', String(resState.format === key));
    b.className = `px-2.5 py-1 rounded-full text-xs transition-all border ${resState.format === key ? 'font-semibold bg-m3-blueSoft text-m3-blue border-m3-blue/40' : 'font-medium text-m3-muted border-m3-border hover:text-m3-text'}`;
    b.textContent = label;
    b.onclick = () => setResourceFormat(key);
    bar.appendChild(b);
  });

  const list = document.getElementById('res-list');
  list.innerHTML = '';
  if (resState.loading) {
    for (let i = 0; i < 3; i++) {
      const sk = document.createElement('div');
      sk.className = 'h-[76px] rounded-xl border border-m3-border bg-m3-bg animate-pulse';
      list.appendChild(sk);
    }
    const note = document.createElement('p');
    note.className = 'text-xs text-m3-muted';
    note.textContent = 'Searching the web for the best matches...';
    list.appendChild(note);
  } else if (resState.error) {
    const q = encodeURIComponent(resState.topic);
    const box = document.createElement('div');
    box.className = 'p-3.5 rounded-xl bg-m3-amberSoft border border-m3-amber/40 text-xs text-m3-text space-y-2';
    const msg = document.createElement('p');
    msg.textContent = resState.error;
    const links = document.createElement('div');
    links.className = 'flex flex-wrap gap-2';
    [['Search YouTube', `https://www.youtube.com/results?search_query=${q}`], ['Search Google', `https://www.google.com/search?q=${q}`]].forEach(([t, u]) => {
      const a = document.createElement('a');
      a.href = u; a.target = '_blank'; a.rel = 'noopener noreferrer';
      a.className = 'px-3 py-1 rounded-full bg-m3-surface border border-m3-border font-medium hover:text-m3-blue';
      a.textContent = `${t} ↗`;
      links.appendChild(a);
    });
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.className = 'px-3 py-1 rounded-full bg-m3-blue text-white font-semibold';
    retry.textContent = 'Try again';
    retry.onclick = () => { resState.error = ''; fetchResources(resState.format === 'all' ? 'all' : resState.format); };
    links.appendChild(retry);
    box.append(msg, links);
    list.appendChild(box);
  } else {
    const rows = visibleResources();
    if (resState.mock) {
      const m = document.createElement('p');
      m.className = 'text-[11px] text-m3-muted';
      m.textContent = 'Offline demo: these open search pages. Live mode shows real, grounded links.';
      list.appendChild(m);
    }
    rows.forEach((r) => list.appendChild(resourceRow(r)));
    if (!rows.length && resState.items.length) {
      const empty = document.createElement('div');
      empty.className = 'p-3.5 rounded-xl bg-m3-bg border border-m3-border text-xs text-m3-muted space-y-2';
      const label = (RES_FORMATS.find(([k]) => k === resState.format) || ['', 'this format'])[1];
      empty.innerHTML = '<p>Nothing in this view yet.</p>';
      if (resState.format !== 'all') {
        const more = document.createElement('button');
        more.type = 'button';
        more.className = 'px-3 py-1 rounded-full bg-m3-blue text-white font-semibold';
        more.textContent = `Search for more: ${label}`;
        more.onclick = () => fetchResources(resState.format);
        empty.appendChild(more);
      }
      list.appendChild(empty);
    }
  }

  // Google requires its Search Suggestions widget to be shown with grounded results.
  // It is third-party HTML, so it lives in a script-less sandboxed frame.
  const wrap = document.getElementById('res-suggest-wrap');
  const frame = document.getElementById('res-suggest-frame');
  if (resState.html && !resState.loading) { frame.srcdoc = resState.html; wrap.classList.remove('hidden'); }
  else { wrap.classList.add('hidden'); }
}

function buildMockResources(p) {
  const q = encodeURIComponent(p.topic || 'learning');
  const scam = /upi|scam|fraud|cyber|voice clone|kyc/i.test(p.topic || '');
  const items = scam ? [
    { title: 'UPI and AI voice-clone scam awareness (YouTube search)', type: 'youtube', is_paid: false, source: 'YouTube', url: `https://www.youtube.com/results?search_query=UPI+scam+awareness`, why_it_fits: `Short visual explainers that fit a ${p.duration_minutes}-minute session.` },
    { title: 'National Cyber Crime Reporting Portal', type: 'article', is_paid: false, source: 'Govt. of India (I4C)', url: 'https://cybercrime.gov.in/', why_it_fits: 'The official place to report a fraud, the action in your last step.' },
    { title: 'NPCI: safe UPI practices', type: 'article', is_paid: false, source: 'NPCI', url: 'https://www.npci.org.in/', why_it_fits: 'Plain-language rules straight from the UPI operator.' },
    { title: 'Online fraud prevention books (Google Books search)', type: 'book', is_paid: true, source: 'Google Books', url: 'https://www.google.com/search?tbm=bks&q=online+fraud+prevention', why_it_fits: 'Go deeper once the basics feel easy.' },
    { title: 'Online fraud awareness courses (Udemy search)', type: 'course', is_paid: true, source: 'Udemy', url: 'https://www.udemy.com/courses/search/?q=online+fraud+awareness', why_it_fits: 'Structured paid courses if you want certificates.' },
  ] : [
    { title: `${p.topic} (YouTube search)`, type: 'youtube', is_paid: false, source: 'YouTube', url: `https://www.youtube.com/results?search_query=${q}`, why_it_fits: `Pick a video near ${p.duration_minutes} minutes for a first pass.` },
    { title: `${p.topic} (Khan Academy)`, type: 'article', is_paid: false, source: 'Khan Academy', url: 'https://www.khanacademy.org/', why_it_fits: 'Free, step-by-step practice at your own pace.' },
    { title: `${p.topic} (web search)`, type: 'article', is_paid: false, source: 'Google Search', url: `https://www.google.com/search?q=${q}`, why_it_fits: 'Browse documentation and guides to confirm what you learned.' },
    { title: `${p.topic} (Google Books search)`, type: 'book', is_paid: true, source: 'Google Books', url: `https://www.google.com/search?tbm=bks&q=${q}`, why_it_fits: 'A longer read once you are past the basics.' },
    { title: `${p.topic} (Coursera search)`, type: 'course', is_paid: true, source: 'Coursera', url: `https://www.coursera.org/search?query=${q}`, why_it_fits: 'Structured courses if you want a full path.' },
  ];
  const out = items.filter((r) => (p.include_paid || !r.is_paid) && (p.preferred_format === 'all' || r.type === p.preferred_format));
  return { resources: out, search_suggestions_html: '', queries: [], mock: true };
}
