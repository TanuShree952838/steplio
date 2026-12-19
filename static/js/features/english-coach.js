/* English pronunciation and vocabulary coach. */
// -----------------------------------------------------------------------
// 13. ENGLISH PRONUNCIATION & VOCAB COACH
// -----------------------------------------------------------------------
const ENGLISH_WORDS = [
  { word: 'Pronunciation', syllables: [{ t: 'pro', s: 0 }, { t: 'nun', s: 0 }, { t: 'see', s: 0 }, { t: 'AY', s: 1 }, { t: 'shun', s: 0 }], tip: 'Stress "AY" par rakho — "pro-nun-see-AY-shun".', fix: 'Avoid "pro-NOUN-ciation".', sentence: 'Clear pronunciation helps your team understand ideas on the first call.' },
  { word: 'Schedule', syllables: [{ t: 'SKED', s: 1 }, { t: 'jool', s: 0 }], tip: 'Samay-sarni — "SKED-jool" (US) ya "SHED-yool" (UK).', fix: 'Keep the first syllable crisp.', sentence: 'Let us review the project schedule before the demo.' },
  { word: 'Comfortable', syllables: [{ t: 'KUMF', s: 1 }, { t: 'ter', s: 0 }, { t: 'bul', s: 0 }], tip: 'Sirf 3 beats mein bolo: "KUMF-ter-bul".', fix: 'Avoid "com-FOR-ta-ble".', sentence: 'Make sure everyone feels comfortable asking questions.' },
  { word: 'Wednesday', syllables: [{ t: 'WENZ', s: 1 }, { t: 'day', s: 0 }], tip: 'Beech ka "d" silent rehta hai — seedha "WENZ-day".', fix: 'Drop the silent d.', sentence: 'We ship our update every Wednesday morning.' },
  { word: 'Colleague', syllables: [{ t: 'KOL', s: 1 }, { t: 'eeg', s: 0 }], tip: 'Saath kaam karne wala — "KOL-eeg" bolo.', fix: 'Avoid saying "college".', sentence: 'I checked the checklist with my colleague.' },
];
const VOCAB_DECK = [
  { word: 'Revert', meaning: 'Means "go back", not "reply".', mistake: '"Please revert back."', better: '"Please reply / get back to me."', ex: 'Could you get back to me once you review this?' },
  { word: 'Prepone', meaning: 'Moving a meeting earlier.', mistake: '"Prepone the call to 2 PM."', better: '"Move the call up to 2 PM."', ex: 'Can we move the call up by thirty minutes?' },
  { word: 'Do the needful', meaning: 'Vague formal phrasing.', mistake: '"Kindly do the needful."', better: '"Please approve the request today."', ex: 'Could you approve the budget alert today?' },
  { word: 'Articulate', meaning: 'Express clearly in plain words.', mistake: '"Tell nicely."', better: '"Articulate the trade-off clearly."', ex: 'She articulated the trade-off in one sentence.' },
];
let enState = { idx: 0, showSent: false };

function openEnglishCoach() {
  hideError(); hideAllMainViews(); updateTopNav('learn');
  document.getElementById('english-coach-view').classList.remove('hidden');
  renderEnglishCoach();
  renderVocabDeck();
}

function renderEnglishCoach() {
  const pills = document.getElementById('en-word-pills');
  pills.innerHTML = '';
  ENGLISH_WORDS.forEach((w, i) => {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = w.word;
    b.onclick = () => { enState.idx = i; enState.showSent = false; document.getElementById('en-practice-result').classList.add('hidden'); renderEnglishCoach(); };
    b.className = i === enState.idx ? 'px-3 py-1 rounded-full text-xs font-semibold bg-m3-blue text-white' : 'px-3 py-1 rounded-full text-xs bg-m3-bg border border-m3-border text-m3-muted';
    pills.appendChild(b);
  });
  const cur = ENGLISH_WORDS[enState.idx];
  document.getElementById('en-current-word').textContent = cur.word;
  document.getElementById('en-hinglish-tip').textContent = cur.tip;
  document.getElementById('en-clarity-fix').textContent = cur.fix;
  document.getElementById('en-real-sentence').textContent = `"${cur.sentence}"`;
  document.getElementById('en-sentence-box').classList.toggle('hidden', !enState.showSent);
  document.getElementById('en-sentence-toggle-label').textContent = enState.showSent ? 'Hide sentence' : 'Use it in a real sentence';
  document.getElementById('speech-synth-status').textContent = 'speechSynthesis' in window ? 'Audio ready' : 'Audio unavailable';

  const row = document.getElementById('en-syllables-row');
  row.innerHTML = '';
  cur.syllables.forEach((syl, i) => {
    const sp = document.createElement('span');
    sp.className = syl.s ? 'px-3 py-1 rounded-xl text-sm font-mono font-bold bg-m3-blue text-white' : 'px-2.5 py-1 rounded-xl text-sm font-mono bg-m3-surface border border-m3-border text-m3-muted';
    sp.textContent = syl.t;
    row.appendChild(sp);
    if (i < cur.syllables.length - 1) { const d = document.createElement('span'); d.textContent = '·'; d.className = 'text-m3-muted font-bold'; row.appendChild(d); }
  });
}

function toggleRealSentence() { enState.showSent = !enState.showSent; renderEnglishCoach(); }
function speakText(text, rate = 1.0) {
  if (!('speechSynthesis' in window)) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text); u.lang = 'en-US'; u.rate = rate;
  window.speechSynthesis.speak(u);
}
function speakCurrentWord(r) { speakText(ENGLISH_WORDS[enState.idx].word, r); }
function speakCurrentSentence(r) { speakText(ENGLISH_WORDS[enState.idx].sentence, r); }

function startSayItCheck() {
  const note = document.getElementById('en-recognition-note');
  const fb = document.getElementById('en-manual-fallback');
  const lbl = document.getElementById('en-say-it-label');
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  note.classList.add('hidden');
  if (!SR) {
    note.textContent = 'Browser mic recognition unavailable—type what you practiced below.';
    note.classList.remove('hidden'); fb.classList.remove('hidden');
    return;
  }
  try {
    const rec = new SR(); rec.lang = 'en-US'; rec.interimResults = false;
    lbl.textContent = 'Listening...';
    rec.onresult = (e) => evaluateSpokenText(e.results?.[0]?.[0]?.transcript || '');
    rec.onerror = () => { note.textContent = 'Mic unavailable—use text check below.'; note.classList.remove('hidden'); fb.classList.remove('hidden'); lbl.textContent = 'Say It'; };
    rec.onend = () => { lbl.textContent = 'Say It'; };
    rec.start();
  } catch (_e) { fb.classList.remove('hidden'); lbl.textContent = 'Say It'; }
}

function evaluateSpokenText(raw) {
  const txt = String(raw || '').trim();
  if (!txt) return;
  const cur = ENGLISH_WORDS[enState.idx];
  const target = (enState.showSent ? cur.sentence : cur.word).toLowerCase().replace(/[^a-z0-9\s]/g, '').split(/\s+/).filter(Boolean);
  const heard = new Set(txt.toLowerCase().replace(/[^a-z0-9\s]/g, '').split(/\s+/).filter(Boolean));
  const chips = document.getElementById('en-word-match-chips');
  chips.innerHTML = '';
  let hits = 0;
  target.forEach((tok) => {
    const ok = heard.has(tok); if (ok) hits++;
    const sp = document.createElement('span');
    sp.className = ok ? 'px-2 py-0.5 rounded-full text-xs font-semibold bg-m3-greenSoft text-m3-green' : 'px-2 py-0.5 rounded-full text-xs font-semibold bg-m3-amberSoft text-m3-amberText';
    sp.textContent = `${ok ? '✓' : '•'} ${tok}`;
    chips.appendChild(sp);
  });
  const pct = target.length ? Math.round((hits / target.length) * 100) : 0;
  document.getElementById('en-transcript-text').textContent = `Heard: "${txt}"`;
  document.getElementById('en-match-badge').textContent = `${pct}% match`;
  document.getElementById('en-match-badge').className = pct >= 75 ? 'font-mono text-xs px-2 py-0.5 rounded-full bg-m3-greenSoft text-m3-green font-semibold' : 'font-mono text-xs px-2 py-0.5 rounded-full bg-m3-amberSoft text-m3-amberText font-semibold';
  document.getElementById('en-practice-result').classList.remove('hidden');
  if (pct >= 75) bumpStreak();
}

function renderVocabDeck() {
  const deck = document.getElementById('en-vocab-deck');
  deck.innerHTML = '';
  VOCAB_DECK.forEach((c, idx) => {
    const d = document.createElement('div');
    d.className = 'p-3 rounded-xl bg-m3-bg border border-m3-border space-y-1.5';
    d.innerHTML = `
      <div class="flex items-center justify-between">
        <strong class="text-xs font-bold text-m3-text">${escapeHtml(c.word)}</strong>
        <button type="button" data-action="speakVocabExample" data-args="[${idx}]" class="px-2 py-0.5 rounded-full text-[11px] bg-m3-surface border border-m3-border">🔊 Hear</button>
      </div>
      <p class="text-[11px] text-m3-muted">${escapeHtml(c.meaning)}</p>
      <p class="text-[11px] text-m3-red">✕ ${escapeHtml(c.mistake)}</p>
      <p class="text-[11px] text-m3-green font-medium">✓ ${escapeHtml(c.better)}</p>
    `;
    deck.appendChild(d);
  });
}
