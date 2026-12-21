#!/usr/bin/env python3
"""Record the Steplio demo video from the real app (sample lessons, ?mock=1): no AI call, nothing leaves localhost.

    GEMINI_API_KEY=placeholder TRUSTED_PROXY_HOPS=0 uvicorn main:app --port 8000      # terminal 1
    python media/record_demo.py                                                       # terminal 2 -> media/steplio-demo.mp4

Needs Chrome, the `websockets` package, and on macOS: `say`, `afconvert` and `swiftc` (the MP4 is encoded by Apple's
H.264 encoder through media/encode_video.swift, so ffmpeg is not required). Voiceover uses the macOS Indian English voice;
pass --no-voice for a captions-only video."""
from __future__ import annotations

import argparse
import asyncio
import base64
import json
import os
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.request
import wave
from pathlib import Path

import websockets

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from capture_screenshots import find_chrome  # noqa: E402

W, H, FPS = 1280, 720, 30
VOICE = "Tara"   # macOS en_IN voice

# (scene id, voiceover line, minimum seconds). Caption text lives with the actions below.
SCENES = [
    ("title", "Most learning tools jump straight to quiz questions. Steplio teaches first, then checks.", 6.0),
    ("home", "Pick any topic, a time and a level. Steplio builds a short visual lesson.", 8.0),
    ("teach", "Every step starts with a short read, then a three-frame story, or a diagram.", 9.5),
    ("voice", "Listen in Indian English or Hindi, and pick the tone that suits you.", 6.5),
    ("check", "Then a quick check. A wrong answer gets a specific explanation, the common mistake, and three levels of hints.", 10.5),
    ("rule", "Skip the check any time, and see the rule as theory versus practice.", 7.0),
    ("scenario", "Some steps are real situations. Choose an action, and learn why.", 8.5),
    ("library", "The library is free first. Include paid stays off unless you turn it on.", 6.5),
    ("history", "Streaks stay on your device. Schedule a study session with Google Calendar, as a link or an I C S file.", 8.5),
    ("end", "Steplio runs on Cloud Run with Gemini on Vertex A I. Free first. Guest only. Try it at the link below.", 7.5),
]

HELPERS = r"""
window.__demo = {
  cap(t){ let d=document.getElementById('demo-cap'); if(!t){ if(d) d.style.opacity='0'; return; }
    if(!d){ d=document.createElement('div'); d.id='demo-cap'; d.style.cssText='position:fixed;left:50%;top:76px;transform:translateX(-50%);z-index:99999;max-width:1040px;padding:10px 24px;border-radius:16px;background:rgba(11,42,91,.94);color:#fff;font:600 22px/1.3 -apple-system,Helvetica,Arial,sans-serif;text-align:center;box-shadow:0 10px 30px rgba(0,0,0,.25);transition:opacity .35s'; document.body.appendChild(d); }
    d.textContent=t; d.style.opacity='1'; },
  card(html){ let d=document.getElementById('demo-card'); if(!html){ if(d){ d.style.opacity='0'; setTimeout(()=>d.remove(),450);} return; }
    if(!d){ d=document.createElement('div'); d.id='demo-card'; d.style.cssText='position:fixed;inset:0;z-index:100000;display:flex;align-items:center;justify-content:center;text-align:center;color:#fff;font-family:-apple-system,Helvetica,Arial,sans-serif;background:linear-gradient(135deg,#0b2a5b 0%,#1a73e8 62%,#6a3fd1 100%);transition:opacity .45s'; document.body.appendChild(d); }
    d.innerHTML=html; d.style.opacity='1'; },
  scroll(y, ms){ return new Promise(res=>{ const y0=scrollY, t0=performance.now(); const ease=t=>t<.5?2*t*t:1-Math.pow(-2*t+2,2)/2;
    const step=now=>{ const k=Math.min(1,(now-t0)/ms); scrollTo(0,y0+(y-y0)*ease(k)); k<1?requestAnimationFrame(step):res(); }; requestAnimationFrame(step); }); },
  top(sel, off){ const e=document.querySelector(sel); return e? Math.max(0,e.getBoundingClientRect().top+scrollY-(off||90)) : 0; },
  btn(text){ const b=[...document.querySelectorAll('button')].find(x=>x.textContent.trim()===text); if(b) b.click(); return !!b; },
  async type(id, text, ms){ const t=document.getElementById(id); t.focus(); t.value=''; for(const ch of text){ t.value+=ch; t.dispatchEvent(new Event('input',{bubbles:true})); await new Promise(r=>setTimeout(r,ms||45)); } },
};
"""


class Cdp:
    def __init__(self, ws, frames_dir: Path):
        self.ws, self.n, self.futs, self.frames, self.dir = ws, 0, {}, [], frames_dir
        self.task = asyncio.create_task(self._reader())

    async def _reader(self):
        async for raw in self.ws:
            m = json.loads(raw)
            if "id" in m:
                f = self.futs.pop(m["id"], None)
                if f and not f.done():
                    f.set_exception(RuntimeError(str(m["error"]))) if "error" in m else f.set_result(m.get("result", {}))
            elif m.get("method") == "Page.screencastFrame":
                p = m["params"]
                path = self.dir / f"f{len(self.frames):05d}.jpg"
                path.write_bytes(base64.b64decode(p["data"]))
                self.frames.append({"path": str(path), "ts": p["metadata"]["timestamp"]})
                asyncio.create_task(self.call("Page.screencastFrameAck", sessionId=p["sessionId"]))

    async def call(self, method, **params):
        self.n += 1
        fut = asyncio.get_running_loop().create_future()
        self.futs[self.n] = fut
        await self.ws.send(json.dumps({"id": self.n, "method": method, "params": params}))
        return await fut

    async def js(self, expr):
        r = await self.call("Runtime.evaluate", expression=expr, awaitPromise=True, returnByValue=True)
        if r.get("exceptionDetails"):
            raise RuntimeError(r["exceptionDetails"].get("exception", {}).get("description", "js error")[:300])
        return r.get("result", {}).get("value")


def make_voice(tmp: Path, use_voice: bool):
    """Returns {scene: (wav_path, seconds)} using macOS say + afconvert (44.1 kHz mono PCM)."""
    out = {}
    if not use_voice:
        return out
    for sid, line, _ in SCENES:
        aiff, wav = tmp / f"{sid}.aiff", tmp / f"{sid}.wav"
        subprocess.run(["say", "-v", VOICE, "-r", "172", "-o", str(aiff), line], check=True)
        subprocess.run(["afconvert", "-f", "WAVE", "-d", "LEI16@44100", "-c", "1", str(aiff), str(wav)], check=True)
        with wave.open(str(wav)) as w:
            out[sid] = (wav, w.getnframes() / w.getframerate())
    return out


def mix_audio(path: Path, starts: dict, voices: dict, total: float):
    rate = 44100
    buf = bytearray(int(total * rate) * 2)
    for sid, (wavp, _) in voices.items():
        with wave.open(str(wavp)) as w:
            data = w.readframes(w.getnframes())
        off = int(starts[sid] * rate) * 2
        buf[off:off + len(data)] = data[:max(0, len(buf) - off)]
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(rate); w.writeframes(bytes(buf))


async def run(base: str, use_voice: bool, out: Path):
    tmp = Path(tempfile.mkdtemp(prefix="steplio-demo-"))
    (tmp / "frames").mkdir()
    voices = make_voice(tmp, use_voice)
    dur = {sid: max(mn, (voices[sid][1] + 1.0) if sid in voices else 0) for sid, _, mn in SCENES}
    print("scene lengths:", {k: round(v, 1) for k, v in dur.items()}, "| total", round(sum(dur.values()), 1), "s")

    port = 9800 + os.getpid() % 150
    prof = tmp / "profile"
    chrome = subprocess.Popen([find_chrome(), "--headless=new", "--disable-gpu", "--hide-scrollbars", f"--remote-debugging-port={port}",
                               f"--user-data-dir={prof}", "--no-first-run", f"--window-size={W},{H}", "about:blank"],
                              stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        for _ in range(60):
            try:
                tab = next(t for t in json.load(urllib.request.urlopen(f"http://127.0.0.1:{port}/json")) if t["type"] == "page")
                break
            except Exception:
                time.sleep(0.2)
        else:
            sys.exit("Chrome did not start")
        async with websockets.connect(tab["webSocketDebuggerUrl"], max_size=64 * 1024 * 1024) as ws:
            c = Cdp(ws, tmp / "frames")
            await c.call("Page.enable")
            await c.call("Emulation.setDeviceMetricsOverride", width=W, height=H, deviceScaleFactor=1, mobile=False)
            # seed a 4-day streak from a page that runs no app code (otherwise the app overwrites it)
            now = int(time.time() * 1000)
            sessions = [{"id": f"demo{i}", "kind": "lesson", "topic": t, "startedAt": now - i * 86400000 - 600000, "updatedAt": now - i * 86400000,
                         "completedAt": now - i * 86400000, "minutes": 5, "depth": "beginner", "durationSec": 420, "sample": False, "total": 4,
                         "passed": 4, "hintsUsed": 1, "mastery": "solid", "confidence": None, "score": None}
                        for i, t in enumerate(["Spot an AI voice or UPI scam", "Spoken English: syllables and stress", "Baby speech: first words", "Debug p99 latency in a RAG agent"])]
            await c.call("Page.navigate", url=f"{base}/health"); await asyncio.sleep(0.6)
            await c.js(f"localStorage.clear(); localStorage.setItem('stepcheck_history_v1', JSON.stringify({{v:1,sessions:{json.dumps(sessions)}}}))")
            await c.call("Page.navigate", url=f"{base}/?mock=1"); await asyncio.sleep(2.2)
            await c.js(HELPERS)
            await c.js("__demo.card(`<div><div style=\"font-size:88px;font-weight:800;letter-spacing:-3px\">Steplio</div><div style=\"font-size:38px;font-weight:700;margin-top:14px\">Learn in visual steps. Check without spoilers.</div><div style=\"font-size:22px;margin-top:22px;opacity:.9\">Free-first &middot; Guest-only &middot; Powered by Gemini</div></div>`)")
            await asyncio.sleep(0.5)

            await c.call("Page.startScreencast", format="jpeg", quality=88, maxWidth=W, maxHeight=H, everyNthFrame=1)
            t_zero = time.time()
            starts: dict[str, float] = {}

            async def scene(sid, caption, actions):
                starts[sid] = time.time() - t_zero
                if caption is not None:
                    await c.js(f"__demo.cap({json.dumps(caption)})")
                await actions()
                left = dur[sid] - (time.time() - t_zero - starts[sid])
                if left > 0:
                    await asyncio.sleep(left)

            async def s_title():
                await asyncio.sleep(0.1)

            async def s_home():
                await c.js("__demo.card(null)")
                await asyncio.sleep(1.2)
                await c.js("__demo.btn('5m')")
                await c.js("__demo.type('topic-input', 'Spot an AI voice or UPI scam', 55)")
                await asyncio.sleep(0.8)

            async def s_teach():
                await c.js("handleAnalyze()")
                await asyncio.sleep(4.2)                       # staged progress, then the lesson
                await c.js("__demo.scroll(__demo.top('#main-stage-card', 80), 900)"); await asyncio.sleep(1.2)
                await c.js("__demo.scroll(scrollY+380, 2200)"); await asyncio.sleep(0.6)
                await c.js("document.querySelector('[data-show-mode=diagram]')?.click()"); await asyncio.sleep(1.6)
                await c.js("document.querySelector('[data-show-mode=story]')?.click()"); await asyncio.sleep(1.0)

            async def s_voice():
                await c.js("StepcheckTTS.speak('Voices can be cloned. A PIN is only for sending money.'); StepcheckTTS.state.paused=true; StepcheckTTS.state.speaking=false; StepcheckTTS.setTone('friendly')"); await asyncio.sleep(1.2)
                await c.js("__demo.btn('Calm Mentor')"); await asyncio.sleep(1.4)
                await c.js("__demo.btn('Quick Recap')"); await asyncio.sleep(1.4)
                await c.js("__demo.btn('Friendly Peer')"); await asyncio.sleep(0.8)
                await c.js("document.querySelector('[data-action=ttsStop]')?.click()")

            async def s_check():
                await c.js("document.getElementById('try-btn').click()"); await asyncio.sleep(0.5)
                await c.js("__demo.scroll(__demo.top('#try-section', 200), 800)"); await asyncio.sleep(0.6)
                await c.js("__demo.type('attempt-input', 'not sure', 70)"); await asyncio.sleep(0.5)
                await c.js("document.querySelector('[data-action=handleCheckStep]').click()"); await asyncio.sleep(1.6)
                await c.js("document.getElementById('hint-btn')?.click()"); await asyncio.sleep(1.6)
                await c.js("document.getElementById('hint-btn')?.click()"); await asyncio.sleep(1.0)

            async def s_rule():
                await c.js("(document.getElementById('reveal-btn')||document.getElementById('skip-btn'))?.click()"); await asyncio.sleep(0.9)
                await c.js("__demo.scroll(__demo.top('[data-theory]', 110), 1200)"); await asyncio.sleep(1.0)

            async def s_scenario():
                await c.js("document.getElementById('step-continue-btn')?.click()"); await asyncio.sleep(1.2)
                await c.js("__demo.scroll(__demo.top('#situation', 130), 900)"); await asyncio.sleep(1.8)
                await c.js("document.getElementById('option-0')?.click()"); await asyncio.sleep(2.0)
                await c.js("document.getElementById('option-1')?.click()"); await asyncio.sleep(1.6)
                await c.js("__demo.scroll(__demo.top('[data-theory]', 110), 1200)")

            async def s_library():
                await c.js("StepcheckRouter.navigate('/library')"); await asyncio.sleep(1.4)
                await c.js("scrollTo(0,0)")
                await asyncio.sleep(1.8)
                await c.js("__demo.scroll(360, 1800)")

            async def s_history():
                await c.js("StepcheckRouter.navigate('/history')"); await asyncio.sleep(1.5)
                await c.js("scrollTo(0,0)"); await asyncio.sleep(2.0)
                await c.js("__demo.scroll(__demo.top('#tools-panel', 90), 1600)"); await asyncio.sleep(1.8)
                await c.js("__demo.scroll(__demo.top('#hist-export', 280), 1800)")

            async def s_end():
                await c.js("__demo.cap(null)")
                await c.js("__demo.scroll(document.documentElement.scrollHeight, 2200)"); await asyncio.sleep(3.0)
                await c.js("__demo.card(`<div><div style=\"font-size:76px;font-weight:800;letter-spacing:-2px\">Steplio</div><div style=\"font-size:34px;font-weight:700;margin-top:10px\">Live on Cloud Run</div><div style=\"font-size:25px;margin-top:20px;font-family:ui-monospace,Menlo,monospace\">steplio-945919980205.asia-south1.run.app</div><div style=\"font-size:20px;margin-top:20px;opacity:.9\">Gemini &middot; Vertex AI &middot; FastAPI &middot; Strict CSP &middot; Guest-only</div><div style=\"font-size:18px;margin-top:26px;opacity:.8\">Developed by Tanushree Sharma</div></div>`)")

            plan = {
                "title": (None, s_title),
                "home": ("Any topic, any time, any level", s_home),
                "teach": ("1. Teach first: a short read, then a story or diagram", s_teach),
                "voice": ("Indian English / Hindi voices, three tones", s_voice),
                "check": ("2. Check: specific feedback and 3-level hints", s_check),
                "rule": ("3. The rule: theory vs practice (skip any check)", s_rule),
                "scenario": ("Scenario steps: choose an action, learn why", s_scenario),
                "library": ("Free-first library: \"Include paid\" is OFF", s_library),
                "history": ("Guest streaks, JSON export, Google Calendar / .ics", s_history),
                "end": (None, s_end),
            }
            for sid, _, _ in SCENES:
                cap, fn = plan[sid]
                print("  scene", sid, flush=True)
                await scene(sid, cap, fn)
            total = time.time() - t_zero
            await c.call("Page.stopScreencast")
            await asyncio.sleep(0.4)
            frames = [{"path": f["path"], "t": max(0.0, f["ts"] - (c.frames[0]["ts"] - 0.0)) } for f in c.frames]
            # screencast timestamps share the wall clock with t_zero: align them to it
            offset = c.frames[0]["ts"] - t_zero
            frames = [{"path": f["path"], "t": max(0.0, f["ts"] - t_zero)} for f in c.frames]
            frames[0]["t"] = 0.0
            print(f"captured {len(frames)} frames over {total:.1f}s (first frame {offset:+.2f}s from start)")
            c.task.cancel()

        manifest = {"fps": FPS, "width": W, "height": H, "duration": round(total, 2), "frames": frames}
        (tmp / "manifest.json").write_text(json.dumps(manifest))
        audio = None
        if voices:
            audio = tmp / "voice.wav"
            mix_audio(audio, starts, voices, total + 0.5)
        enc = tmp / "encode_video"
        subprocess.run(["swiftc", "-O", str(HERE / "encode_video.swift"), "-o", str(enc)], check=True, stderr=subprocess.DEVNULL)
        subprocess.run([str(enc), str(tmp / "manifest.json"), str(out)] + ([str(audio)] if audio else []), check=True)
        shutil.copy(tmp / "voice.wav", HERE / "voiceover.wav") if audio and "--keep-wav" in sys.argv else None
    finally:
        chrome.terminate()
        shutil.rmtree(tmp, ignore_errors=True)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--base", default="http://localhost:8000")
    ap.add_argument("--no-voice", action="store_true")
    ap.add_argument("--keep-wav", action="store_true")
    ap.add_argument("--out", default=str(HERE / "steplio-demo.mp4"))
    a = ap.parse_args()
    try:
        urllib.request.urlopen(a.base + "/health", timeout=5)
    except Exception:
        sys.exit(f"Start the app first: GEMINI_API_KEY=placeholder TRUSTED_PROXY_HOPS=0 uvicorn main:app --port 8000 ({a.base} not reachable)")
    asyncio.run(run(a.base.rstrip("/"), not a.no_voice, Path(a.out)))
    print("wrote", a.out)
