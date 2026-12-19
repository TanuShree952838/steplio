/* Text to speech: the most natural voice the browser has, with a small player.
 *
 * Voice order (best first): neural/natural cloud voices, then Google, Microsoft and Apple enhanced voices,
 * then any local voice, never eSpeak-style robotic ones when something better exists.
 * Server voices: if GET /api/capabilities reports tts=true (TTS_PROVIDER set on the server), text is
 * synthesized by POST /api/tts instead and the browser voice is the fallback. */
(function () {
  'use strict';

  const BASE_RATE = 0.95;          // slightly slower than the default sounds calmer and clearer
  const SPEEDS = [0.85, 1, 1.2];
  const MAX_CHUNK = 170;           // long utterances get cut off in some browsers

  const synth = 'speechSynthesis' in window ? window.speechSynthesis : null;
  const S = { speed: 1, speaking: false, paused: false, text: '', mode: 'browser', serverTTS: false, audio: null, token: 0 };
  const listeners = new Set();
  let cachedVoice = null;
  let cachedKey = '';

  const emit = () => listeners.forEach((fn) => { try { fn(S); } catch (_e) { /* a bad listener must not stop speech */ } });

  // ---------- voice selection ----------
  function scoreVoice(v, wantLang) {
    const name = `${v.name} ${v.voiceURI || ''}`.toLowerCase();
    const lang = (v.lang || '').toLowerCase().replace('_', '-');
    let s = 0;
    if (!lang.startsWith('en')) return -1000;
    if (/natural|neural|online|premium|enhanced|studio|wavenet|chirp/.test(name)) s += 60;
    if (/google/.test(name)) s += 40;
    if (/microsoft/.test(name)) s += 30;
    if (/siri|samantha|ava|serena|daniel|karen|moira|tessa|rishi|veena|aria|jenny|sonia|neerja/.test(name)) s += 25;
    if (/espeak|festival|compact|novelty|bad news|bahh|bells|boing|bubbles|cellos|zarvox|whisper|trinoids|organ|albert|fred|junior|ralph|kathy|good news/.test(name)) s -= 200;
    if (lang === wantLang) s += 30; else if (lang.slice(0, 2) === wantLang.slice(0, 2)) s += 10;
    if (lang === 'en-in') s += 8;   // this app's learners are mostly in India
    if (v.default) s += 2;
    return s;
  }

  function pickVoice() {
    if (!synth) return null;
    const voices = synth.getVoices();
    if (!voices.length) return null;
    const want = (navigator.language || 'en-US').toLowerCase();
    const key = `${voices.length}|${want}`;
    if (cachedVoice && key === cachedKey) return cachedVoice;
    const best = voices.map((v) => [scoreVoice(v, want), v]).sort((a, b) => b[0] - a[0])[0];
    cachedKey = key;
    cachedVoice = best && best[0] > -1000 ? best[1] : null;
    return cachedVoice;
  }
  if (synth) synth.addEventListener && synth.addEventListener('voiceschanged', () => { cachedVoice = null; emit(); });

  function chunks(text) {
    const parts = String(text).replace(/\s+/g, ' ').trim().match(/[^.!?;:\n]+[.!?;:]*\s*/g) || [];
    const out = [];
    parts.forEach((p) => {
      let t = p.trim();
      while (t.length > MAX_CHUNK) {
        const cut = t.lastIndexOf(' ', MAX_CHUNK) > 40 ? t.lastIndexOf(' ', MAX_CHUNK) : MAX_CHUNK;
        out.push(t.slice(0, cut)); t = t.slice(cut).trim();
      }
      if (t) out.push(t);
    });
    return out;
  }

  // ---------- playback ----------
  function reset() {
    S.token++;
    if (synth) synth.cancel();
    if (S.audio) { try { S.audio.pause(); } catch (_e) { /* already stopped */ } URL.revokeObjectURL(S.audio.src); S.audio = null; }
    S.speaking = false; S.paused = false;
  }

  function speakBrowser(text, rateMul, token) {
    if (!synth) { S.speaking = false; emit(); return; }
    const queue = chunks(text);
    const voice = pickVoice();
    const run = (i) => {
      if (token !== S.token) return;
      if (i >= queue.length) { S.speaking = false; S.paused = false; emit(); return; }
      const u = new SpeechSynthesisUtterance(queue[i]);
      if (voice) { u.voice = voice; u.lang = voice.lang; } else { u.lang = navigator.language || 'en-US'; }
      u.rate = Math.min(1.6, Math.max(0.5, BASE_RATE * rateMul * S.speed));
      u.pitch = 1.0;
      u.onend = () => run(i + 1);
      u.onerror = (e) => { if (e.error === 'canceled' || e.error === 'interrupted') return; S.speaking = false; emit(); };
      synth.speak(u);
    };
    run(0);
  }

  async function speakServer(text, rateMul, token) {
    const res = await fetch('/api/tts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: text.slice(0, 400), lang: navigator.language || 'en-US', speed: Math.min(2, Math.max(0.5, rateMul * S.speed)) }) });
    if (!res.ok) throw new Error('tts ' + res.status);
    const blob = await res.blob();
    if (token !== S.token) return;
    const audio = new Audio(URL.createObjectURL(blob));
    S.audio = audio;
    audio.onended = () => { S.speaking = false; S.paused = false; emit(); };
    audio.onerror = () => { S.speaking = false; emit(); };
    await audio.play();
  }

  async function speak(text, opts = {}) {
    const clean = String(text || '').trim();
    if (!clean) return;
    reset();
    const token = S.token;
    S.text = clean; S.speaking = true; S.paused = false; S.rateMul = opts.rate || 1;
    emit();
    if (S.serverTTS) {
      try { S.mode = 'server'; await speakServer(clean, S.rateMul, token); return; }
      catch (_e) { if (token !== S.token) return; S.mode = 'browser'; }
    } else { S.mode = 'browser'; }
    speakBrowser(clean, S.rateMul, token);
  }

  function toggle() {
    if (!S.text) return;
    if (!S.speaking && !S.paused) { speak(S.text, { rate: S.rateMul }); return; }
    if (S.paused) {
      if (S.audio) S.audio.play(); else if (synth) synth.resume();
      S.paused = false; S.speaking = true;
    } else {
      if (S.audio) S.audio.pause(); else if (synth) synth.pause();
      S.paused = true;
    }
    emit();
  }

  function stop() { reset(); emit(); }

  function setSpeed(x) {
    if (!SPEEDS.includes(x)) return;
    S.speed = x;
    try { localStorage.setItem('stepcheck_tts_speed', String(x)); } catch (_e) { /* private mode */ }
    if (S.speaking && !S.paused && S.text) speak(S.text, { rate: S.rateMul });   // restart so the new speed is heard
    else emit();
  }

  // ---------- player UI ----------
  function injectStyle() {
    const st = document.createElement('style');
    st.textContent = '@keyframes sc-bar{0%,100%{transform:scaleY(.35)}50%{transform:scaleY(1)}}.sc-bars i{display:inline-block;width:3px;height:14px;margin:0 1px;border-radius:2px;background:currentColor;transform-origin:bottom}.sc-bars.on i{animation:sc-bar .9s ease-in-out infinite}.sc-bars.on i:nth-child(2){animation-delay:.15s}.sc-bars.on i:nth-child(3){animation-delay:.3s}@media (prefers-reduced-motion:reduce){.sc-bars.on i{animation:none;transform:scaleY(.8)}}';
    document.head.appendChild(st);
  }

  const ICON_PLAY = '<svg viewBox="0 0 24 24" class="w-5 h-5" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>';
  const ICON_PAUSE = '<svg viewBox="0 0 24 24" class="w-5 h-5" fill="currentColor" aria-hidden="true"><path d="M6 5h4v14H6zM14 5h4v14h-4z"/></svg>';
  const ICON_CLOSE = '<svg viewBox="0 0 24 24" class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';

  function buildPlayer() {
    const bar = document.createElement('div');
    bar.id = 'tts-player';
    bar.setAttribute('role', 'region');
    bar.setAttribute('aria-label', 'Audio player');
    bar.className = 'hidden fixed bottom-3 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-1.5rem)] max-w-md bg-m3-surface border border-m3-border rounded-full shadow-m3-lg pl-2 pr-3 py-2 flex items-center gap-2.5';
    bar.innerHTML = `
      <button type="button" id="tts-toggle" class="w-10 h-10 shrink-0 rounded-full bg-m3-blue text-white inline-flex items-center justify-center hover:bg-m3-blueHover" aria-label="Play or pause"></button>
      <div class="min-w-0 flex-1">
        <div class="flex items-center gap-2 text-m3-blue"><span class="sc-bars" id="tts-bars" aria-hidden="true"><i></i><i></i><i></i></span><span id="tts-status" class="text-[11px] font-semibold text-m3-muted" aria-live="polite"></span></div>
        <p id="tts-text" class="text-xs text-m3-text truncate"></p>
      </div>
      <div class="inline-flex items-center bg-m3-bg rounded-full border border-m3-border p-0.5 shrink-0" role="group" aria-label="Speed" id="tts-speeds"></div>
      <button type="button" id="tts-close" class="w-7 h-7 shrink-0 rounded-full inline-flex items-center justify-center text-m3-muted hover:text-m3-text hover:bg-m3-bg" aria-label="Close audio player">${ICON_CLOSE}</button>`;
    document.body.appendChild(bar);
    const speeds = bar.querySelector('#tts-speeds');
    SPEEDS.forEach((x) => {
      const b = document.createElement('button');
      b.type = 'button'; b.dataset.speed = String(x); b.textContent = `${x}x`;
      b.onclick = () => setSpeed(x);
      speeds.appendChild(b);
    });
    bar.querySelector('#tts-toggle').onclick = toggle;
    bar.querySelector('#tts-close').onclick = stop;
    return bar;
  }

  function render(bar) {
    const active = S.speaking || S.paused;
    bar.classList.toggle('hidden', !active);
    bar.querySelector('#tts-toggle').innerHTML = S.speaking && !S.paused ? ICON_PAUSE : ICON_PLAY;
    bar.querySelector('#tts-bars').classList.toggle('on', S.speaking && !S.paused);
    bar.querySelector('#tts-status').textContent = S.paused ? 'Paused' : S.speaking ? 'Speaking' : '';
    bar.querySelector('#tts-text').textContent = S.text;
    bar.querySelectorAll('#tts-speeds button').forEach((b) => {
      const on = Number(b.dataset.speed) === S.speed;
      b.setAttribute('aria-pressed', String(on));
      b.className = `px-2 py-1 rounded-full text-[11px] ${on ? 'font-semibold bg-m3-blue text-white' : 'font-medium text-m3-muted hover:text-m3-text'}`;
    });
  }

  // A reusable "Listen" button for any text.
  function listenButton(getText, label) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-m3-surface border border-m3-border text-m3-text hover:border-m3-blue hover:text-m3-blue';
    b.innerHTML = '<span class="material-symbols-outlined text-[16px]" aria-hidden="true">volume_up</span><span></span>';
    b.lastChild.textContent = label || 'Listen';
    b.onclick = () => speak(typeof getText === 'function' ? getText() : getText);
    return b;
  }

  function init() {
    try { const saved = Number(localStorage.getItem('stepcheck_tts_speed')); if (SPEEDS.includes(saved)) S.speed = saved; } catch (_e) { /* private mode */ }
    injectStyle();
    const bar = buildPlayer();
    listeners.add(() => render(bar));
    render(bar);
    fetch('/api/capabilities').then((r) => (r.ok ? r.json() : {})).then((c) => { S.serverTTS = Boolean(c && c.tts); }).catch(() => { /* offline or older server */ });
  }

  window.StepcheckTTS = { speak, stop, toggle, setSpeed, pickVoice, scoreVoice, chunks, listenButton, state: S, SPEEDS };
  // Existing call sites: speakText(text, rate) where rate 1 is normal and below 1 is "slow".
  window.speakText = (text, rate) => speak(text, { rate: rate || 1 });
  document.addEventListener('visibilitychange', () => { if (document.hidden && S.speaking && !S.paused) toggle(); });
  window.addEventListener('pagehide', stop);
  init();                                  // this script is loaded at the end of <body>, so the DOM is ready
})();
