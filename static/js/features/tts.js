/* Text to speech: the most natural voice the browser has, a voice/tone chooser, and a small player.
 *
 * Voice groups: Indian English (en-IN), Hindi / Hinglish-friendly (hi-IN) and Global English (other en-*).
 * "Auto" per group picks the best voice in it (neural/natural first, then Google, Microsoft, Apple, then any local
 * voice, never eSpeak-style robotic ones). If the browser has no voice for the chosen group we say so and use the best
 * available one instead of failing silently. The learner's voice and tone are remembered in localStorage.
 * Tones are tuned rate/pitch presets. Server voices: if GET /api/capabilities reports tts=true (TTS_PROVIDER set on the
 * server), text is synthesized by POST /api/tts (sending lang en-IN/hi-IN/en-US, speed and pitch) and the browser voice
 * is the fallback, so a cloud Indian/Hindi neural voice can be plugged in later without touching this UI. */
(function () {
  'use strict';

  const SPEEDS = [0.85, 1, 1.2];
  const TONES = {
    calm: { label: 'Calm Mentor', rate: 0.90, pitch: 0.98 },
    friendly: { label: 'Friendly Peer', rate: 1.00, pitch: 1.05 },
    quick: { label: 'Quick Recap', rate: 1.18, pitch: 1.00 },
  };
  const GROUPS = {
    in: { label: 'Indian English', lang: 'en-IN' },
    hi: { label: 'Hindi / Hinglish-friendly', lang: 'hi-IN' },
    global: { label: 'Global English', lang: 'en-US' },
  };
  const NOTE = 'Best available browser voice selected';
  const K_VOICE = 'steplio_tts_voice', K_TONE = 'steplio_tts_tone';
  const MAX_CHUNK = 170;           // long utterances get cut off in some browsers

  const synth = 'speechSynthesis' in window ? window.speechSynthesis : null;
  const S = { speed: 1, speaking: false, paused: false, text: '', mode: 'browser', serverTTS: false, audio: null, token: 0, voicePref: 'auto:in', tone: 'calm', note: '' };
  const listeners = new Set();
  let cachedVoice = null;
  let cachedKey = '';

  const emit = () => listeners.forEach((fn) => { try { fn(S); } catch (_e) { /* a bad listener must not stop speech */ } });

  // ---------- voice selection ----------
  const langOf = (v) => (v.lang || '').toLowerCase().replace('_', '-');
  const INDIAN_NAMES = /heera|ravi|neerja|prabhat|swara|madhur|kalpana|hemant|lekha|veena|rishi|aditi/;
  function groupOf(v) {
    const lang = langOf(v), name = `${v.name} ${v.voiceURI || ''}`.toLowerCase();
    if (lang.startsWith('hi')) return 'hi';
    if (lang === 'en-in' || (lang.startsWith('en') && INDIAN_NAMES.test(name))) return 'in';
    if (lang.startsWith('en')) return 'global';
    return null;
  }

  // Higher is better; below -500 means "not usable for this language".
  function scoreVoice(v, wantLang) {
    const name = `${v.name} ${v.voiceURI || ''}`.toLowerCase();
    const lang = langOf(v);
    const want = String(wantLang || 'en-US').toLowerCase().replace('_', '-');
    let s = 0;
    if (lang.slice(0, 2) !== want.slice(0, 2)) return -1000;
    if (/natural|neural|online|premium|enhanced|studio|wavenet|chirp/.test(name)) s += 60;
    if (/google/.test(name)) s += 40;
    if (/microsoft/.test(name)) s += 30;
    if (/siri|samantha|ava|serena|daniel|karen|moira|tessa|rishi|veena|aria|jenny|sonia|neerja|heera|ravi|swara/.test(name)) s += 25;
    if (/espeak|festival|compact|novelty|bad news|bahh|bells|boing|bubbles|cellos|zarvox|whisper|trinoids|organ|albert|fred|junior|ralph|kathy|good news/.test(name)) s -= 200;
    if (lang === want) s += 30; else s += 10;
    if (v.default) s += 2;
    return s;
  }

  function voiceList() { return synth ? synth.getVoices() : []; }
  function inGroup(g) { return voiceList().filter((v) => groupOf(v) === g).map((v) => [scoreVoice(v, GROUPS[g].lang), v]).filter(([sc]) => sc > -500).sort((a, b) => b[0] - a[0]).map(([, v]) => v); }

  // Works out the voice to use: { voice, group, note }. note is non-empty when the wanted voice is missing.
  function resolve() {
    const pref = S.voicePref;
    if (pref.startsWith('v:')) {
      const hit = voiceList().find((v) => (v.voiceURI || v.name) === pref.slice(2));
      if (hit) return { voice: hit, group: groupOf(hit) || 'global', note: '' };
    }
    const want = pref.startsWith('auto:') && GROUPS[pref.slice(5)] ? pref.slice(5) : 'in';
    const order = want === 'hi' ? ['hi', 'in', 'global'] : want === 'in' ? ['in', 'global'] : ['global', 'in'];
    for (const g of order) {
      const best = inGroup(g)[0];
      if (best) return { voice: best, group: g, note: g === want || want === 'global' ? '' : NOTE };
    }
    return { voice: null, group: want, note: voiceList().length && want !== 'global' ? NOTE : '' };
  }

  function pickVoice() { return resolve().voice; }
  if (synth) synth.addEventListener && synth.addEventListener('voiceschanged', () => { fillVoiceSelect(true); emit(); });

  // The numbers the next utterance (or server request) will use.
  function settings() {
    const r = resolve(), t = TONES[S.tone] || TONES.calm, mul = S.rateMul || 1;
    return {
      rate: Math.min(2, Math.max(0.5, +(t.rate * mul * S.speed).toFixed(3))), pitch: t.pitch,
      lang: r.voice ? r.voice.lang : GROUPS[r.group].lang, group: r.group, note: r.note, voice: r.voice,
    };
  }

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
    const cfg = settings(), voice = cfg.voice;
    const run = (i) => {
      if (token !== S.token) return;
      if (i >= queue.length) { S.speaking = false; S.paused = false; emit(); return; }
      const u = new SpeechSynthesisUtterance(queue[i]);
      if (voice) { u.voice = voice; u.lang = voice.lang; } else { u.lang = navigator.language || 'en-US'; }
      u.rate = cfg.rate;
      u.pitch = cfg.pitch;
      u.onend = () => run(i + 1);
      u.onerror = (e) => { if (e.error === 'canceled' || e.error === 'interrupted') return; S.speaking = false; emit(); };
      synth.speak(u);
    };
    run(0);
  }

  async function speakServer(text, rateMul, token) {
    const cfg = settings();
    const res = await fetch('/api/tts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: text.slice(0, 400), lang: cfg.group === 'hi' ? 'hi-IN' : cfg.group === 'in' ? 'en-IN' : 'en-US', speed: cfg.rate, pitch: cfg.pitch }) });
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

  const save = (k, v) => { try { localStorage.setItem(k, v); } catch (_e) { /* private mode */ } };
  const load = (k) => { try { return localStorage.getItem(k); } catch (_e) { return null; } };
  function restartIfPlaying() {
    if (S.speaking && !S.paused && S.text) speak(S.text, { rate: S.rateMul });   // restart so the change is heard
    else emit();
  }

  function setSpeed(x) {
    x = Number(x);
    if (!SPEEDS.includes(x)) return;
    S.speed = x;
    save('stepcheck_tts_speed', String(x));
    restartIfPlaying();
  }
  function setTone(key) {
    if (!TONES[key]) return;
    S.tone = key; save(K_TONE, key);
    restartIfPlaying();
  }
  function setVoice(pref) {
    const ok = /^auto:(in|hi|global)$/.test(pref) || (/^v:.{1,200}$/.test(pref));
    if (!ok) return;
    S.voicePref = pref; save(K_VOICE, pref);
    restartIfPlaying();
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
    bar.className = 'hidden fixed bottom-3 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-1.5rem)] max-w-xl bg-m3-surface border border-m3-border rounded-3xl shadow-m3-lg px-3 py-2.5 space-y-2';
    bar.innerHTML = `
      <div class="flex items-center gap-2.5">
        <button type="button" id="tts-toggle" class="w-10 h-10 shrink-0 rounded-full bg-m3-blue text-white inline-flex items-center justify-center hover:bg-m3-blueHover" data-action="ttsToggle" aria-label="Play or pause"></button>
        <div class="min-w-0 flex-1">
          <div class="flex items-center gap-2 text-m3-blue"><span class="sc-bars" id="tts-bars" aria-hidden="true"><i></i><i></i><i></i></span><span id="tts-status" class="text-[11px] font-semibold text-m3-muted" aria-live="polite"></span></div>
          <p id="tts-text" class="text-xs text-m3-text truncate"></p>
        </div>
        <button type="button" id="tts-close" class="w-7 h-7 shrink-0 rounded-full inline-flex items-center justify-center text-m3-muted hover:text-m3-text hover:bg-m3-bg" data-action="ttsStop" aria-label="Close audio player">${ICON_CLOSE}</button>
      </div>
      <div class="flex flex-wrap items-center gap-x-3 gap-y-2 pt-1.5 border-t border-m3-border/70">
        <label class="inline-flex items-center gap-1.5 text-[11px] font-semibold text-m3-muted min-w-0">Voice
          <select id="tts-voice" data-on-change="setVoice" aria-label="Voice and accent" class="max-w-[190px] truncate text-[11px] font-medium text-m3-text bg-m3-bg border border-m3-border rounded-full pl-2.5 pr-6 py-1 focus:outline-none focus:ring-2 focus:ring-m3-blue"></select></label>
        <div class="inline-flex items-center bg-m3-bg rounded-full border border-m3-border p-0.5" role="group" aria-label="Tone" id="tts-tones"></div>
        <div class="inline-flex items-center bg-m3-bg rounded-full border border-m3-border p-0.5 ml-auto" role="group" aria-label="Speed" id="tts-speeds"></div>
      </div>
      <p id="tts-note" class="hidden text-[11px] text-m3-muted" role="status"></p>`;
    document.body.appendChild(bar);
    const speeds = bar.querySelector('#tts-speeds');
    SPEEDS.forEach((x) => {
      const b = document.createElement('button');
      b.type = 'button'; b.dataset.speed = String(x); b.textContent = `${x}x`;
      b.setAttribute('data-action', 'setTtsSpeed'); b.setAttribute('data-args', `[${x}]`);
      speeds.appendChild(b);
    });
    const tones = bar.querySelector('#tts-tones');
    Object.entries(TONES).forEach(([key, t]) => {
      const b = document.createElement('button');
      b.type = 'button'; b.dataset.tone = key; b.textContent = t.label; b.title = `${t.label}: rate ${t.rate}, pitch ${t.pitch}`;
      b.setAttribute('data-action', 'setTone'); b.setAttribute('data-args', `["${key}"]`);
      tones.appendChild(b);
    });
    return bar;
  }

  function render(bar) {
    const active = S.speaking || S.paused;
    bar.classList.toggle('hidden', !active);
    bar.querySelector('#tts-toggle').innerHTML = S.speaking && !S.paused ? ICON_PAUSE : ICON_PLAY;
    bar.querySelector('#tts-bars').classList.toggle('on', S.speaking && !S.paused);
    bar.querySelector('#tts-status').textContent = S.paused ? 'Paused' : S.speaking ? 'Speaking' : '';
    bar.querySelector('#tts-text').textContent = S.text;
    bar.querySelectorAll('#tts-tones button').forEach((b) => {
      const on = b.dataset.tone === S.tone;
      b.setAttribute('aria-pressed', String(on));
      b.className = `px-2.5 py-1 rounded-full text-[11px] ${on ? 'font-semibold bg-m3-blue text-white' : 'font-medium text-m3-muted hover:text-m3-text'}`;
    });
    fillVoiceSelect(false);
    const note = bar.querySelector('#tts-note'), msg = resolve().note;
    note.textContent = msg; note.classList.toggle('hidden', !msg);
    bar.querySelectorAll('#tts-speeds button').forEach((b) => {
      const on = Number(b.dataset.speed) === S.speed;
      b.setAttribute('aria-pressed', String(on));
      b.className = `px-2 py-1 rounded-full text-[11px] ${on ? 'font-semibold bg-m3-blue text-white' : 'font-medium text-m3-muted hover:text-m3-text'}`;
    });
  }

  // Rebuilds the voice list (smart defaults first, then the voices this browser has, grouped).
  let voiceSig = '';
  function fillVoiceSelect(force) {
    const sel = document.getElementById('tts-voice');
    if (!sel) return;
    const voices = voiceList();
    const sig = voices.map((v) => v.voiceURI || v.name).join('|');
    if (force || sig !== voiceSig || !sel.options.length) {
      voiceSig = sig;
      sel.innerHTML = '';
      const add = (parent, value, label) => { const o = document.createElement('option'); o.value = value; o.textContent = label; parent.appendChild(o); };
      const auto = document.createElement('optgroup'); auto.label = 'Smart defaults';
      Object.entries(GROUPS).forEach(([g, info]) => add(auto, `auto:${g}`, `${info.label} (auto)`));
      sel.appendChild(auto);
      Object.entries(GROUPS).forEach(([g, info]) => {
        const list = inGroup(g);
        if (!list.length) return;
        const og = document.createElement('optgroup'); og.label = info.label;
        list.slice(0, 12).forEach((v) => add(og, `v:${v.voiceURI || v.name}`, `${v.name} (${v.lang})`));
        sel.appendChild(og);
      });
    }
    const has = [...sel.options].some((o) => o.value === S.voicePref);
    sel.value = has ? S.voicePref : 'auto:in';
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
    const saved = Number(load('stepcheck_tts_speed')); if (SPEEDS.includes(saved)) S.speed = saved;
    const tone = load(K_TONE); if (TONES[tone]) S.tone = tone;
    const vp = load(K_VOICE); if (vp && (/^auto:(in|hi|global)$/.test(vp) || /^v:.{1,200}$/.test(vp))) S.voicePref = vp;
    injectStyle();
    const bar = buildPlayer();
    listeners.add(() => { try { render(bar); } catch (e) { console.error("tts render", e); window.__ttsErr = String(e); } });
    render(bar);
    fetch('/api/capabilities').then((r) => (r.ok ? r.json() : {})).then((c) => { S.serverTTS = Boolean(c && c.tts); }).catch(() => { /* offline or older server */ });
  }

  window.StepcheckTTS = { speak, stop, toggle, setSpeed, setTone, setVoice, resolve, settings, groupOf, pickVoice, scoreVoice, chunks, listenButton, state: S, SPEEDS, TONES, GROUPS };
  // Existing call sites: speakText(text, rate) where rate 1 is normal and below 1 is "slow".
  window.speakText = (text, rate) => speak(text, { rate: rate || 1 });
  document.addEventListener('visibilitychange', () => { if (document.hidden && S.speaking && !S.paused) toggle(); });
  window.addEventListener('pagehide', stop);
  init();                                  // this script is loaded at the end of <body>, so the DOM is ready
})();
