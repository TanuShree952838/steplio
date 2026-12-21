#!/usr/bin/env python3
"""Capture the Steplio product screenshots with headless Chrome (DevTools protocol, no Playwright needed).

    GEMINI_API_KEY=placeholder TRUSTED_PROXY_HOPS=0 uvicorn main:app --port 8000     # in one terminal
    python media/capture_screenshots.py [--base http://localhost:8000]               # in another

Needs Chrome (set CHROME to a binary path if not found) and the `websockets` package (installed with google-genai).
Everything runs on the built-in sample lessons (?mock=1): no AI call, nothing is sent anywhere but localhost."""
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
from pathlib import Path

import websockets

OUT = Path(__file__).resolve().parent
CHROME_CANDIDATES = ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "google-chrome", "chromium"]
DESKTOP = dict(width=1440, height=900, deviceScaleFactor=2, mobile=False)
MOBILE = dict(width=390, height=844, deviceScaleFactor=2, mobile=True)


def find_chrome() -> str:
    env = os.environ.get("CHROME")
    for c in ([env] if env else []) + CHROME_CANDIDATES:
        if c and (Path(c).exists() or shutil.which(c)):
            return c
    sys.exit("Chrome not found. Set CHROME=/path/to/chrome")


class Page:
    def __init__(self, ws):
        self.ws, self.n = ws, 0

    async def call(self, method, **params):
        self.n += 1
        await self.ws.send(json.dumps({"id": self.n, "method": method, "params": params}))
        while True:
            msg = json.loads(await self.ws.recv())
            if msg.get("id") == self.n:
                if "error" in msg:
                    raise RuntimeError(f"{method}: {msg['error']}")
                return msg.get("result", {})

    async def js(self, expr, wait=0.0):
        r = await self.call("Runtime.evaluate", expression=expr, awaitPromise=True, returnByValue=True)
        if r.get("exceptionDetails"):
            raise RuntimeError(r["exceptionDetails"].get("exception", {}).get("description", "js error")[:300])
        if wait:
            await asyncio.sleep(wait)
        return r.get("result", {}).get("value")

    async def size(self, m):
        await self.call("Emulation.setDeviceMetricsOverride", screenWidth=m["width"], screenHeight=m["height"], **m)
        await self.call("Emulation.setTouchEmulationEnabled", enabled=m["mobile"])

    async def goto(self, url, wait=1.6):
        await self.call("Page.navigate", url=url)
        await asyncio.sleep(wait)

    async def shot(self, name, full=False):
        await self.js("document.fonts.ready.then(() => new Promise(r => setTimeout(r, 900)))")   # icon font and fade-ins settled
        r = await self.call("Page.captureScreenshot", format="png", captureBeyondViewport=full)
        path = OUT / name
        path.write_bytes(base64.b64decode(r["data"]))
        print(f"  saved {name}")


SCROLL_TO_STAGE = "(()=>{const c=document.getElementById('main-stage-card');window.scrollTo(0,Math.max(0,c.getBoundingClientRect().top+scrollY-84));})()"


async def run(base: str) -> None:
    port = 9400 + os.getpid() % 400
    prof = tempfile.mkdtemp(prefix="steplio-shots-")
    chrome = subprocess.Popen([find_chrome(), "--headless=new", "--disable-gpu", "--hide-scrollbars", f"--remote-debugging-port={port}",
                               f"--user-data-dir={prof}", "--no-first-run", "--window-size=1440,900", "about:blank"],
                              stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        for _ in range(50):
            try:
                tabs = json.load(urllib.request.urlopen(f"http://127.0.0.1:{port}/json"))
                page = next(t for t in tabs if t["type"] == "page")
                break
            except Exception:
                time.sleep(0.2)
        else:
            sys.exit("Chrome did not start")
        async with websockets.connect(page["webSocketDebuggerUrl"], max_size=64 * 1024 * 1024) as ws:
            p = Page(ws)
            await p.call("Page.enable")
            home = f"{base}/?mock=1"

            # 01 home: header, wordmark, split hero with the live preview card
            await p.size(DESKTOP)
            await p.goto(home, 2.0)
            await p.js("localStorage.clear()")
            await p.goto(home, 2.0)
            await p.shot("01-hero-split.png")

            # 02 step 1 (teach first): mini-article, story strip, voice and tone bar
            await p.js("loadSampleBreakdown()", 2.0)
            await p.js("localStorage.removeItem('steplio_show_mode'); renderMilestones()", 0.4)
            await p.js("StepcheckTTS.speak('Voices can be cloned.'); StepcheckTTS.state.paused=true; StepcheckTTS.state.speaking=false; StepcheckTTS.setTone('friendly')", 0.6)
            await p.js(SCROLL_TO_STAGE, 0.6)
            await p.shot("02-teach-first-story.png")

            # 03 quick check: a wrong answer, two hint tiers, the specific explanation
            await p.js("document.getElementById('try-btn').click()", 0.4)
            await p.js("const t=document.getElementById('attempt-input'); t.value='idk'; t.dispatchEvent(new Event('input',{bubbles:true}));"
                       "document.querySelector('[data-action=handleCheckStep]').click()", 1.2)
            await p.js("document.getElementById('hint-btn').click()", 0.4)
            await p.js("(document.getElementById('try-section')||document.body).scrollIntoView({block:'center'})", 0.6)
            await p.shot("03-check-hints-feedback.png")

            # 03b skip the check: the rule, theory vs practice
            await p.js("document.getElementById('reveal-btn')?.click()", 0.6)
            await p.js("(document.querySelector('[data-theory]')||document.body).scrollIntoView({block:'center'})", 0.6)
            await p.shot("03b-theory-vs-practice.png")

            # 04 library: free first, "Include paid" OFF
            await p.js("StepcheckRouter.navigate('/library')", 1.2)
            off = await p.js("document.getElementById('lib-paid-toggle').getAttribute('aria-checked')")
            assert off == "false", "Include paid must be OFF for the screenshot"
            await p.js("window.scrollTo(0,0)", 0.3)
            await p.shot("04-library-free-first.png")

            # 05 history: a guest streak (4 days seeded in this throwaway profile), export/import, tools panel
            now = int(time.time() * 1000)
            sessions = [{"id": f"demo{i}", "kind": "lesson", "topic": t, "startedAt": now - i * 86400000 - 600000, "updatedAt": now - i * 86400000,
                         "completedAt": now - i * 86400000, "minutes": 5, "depth": "beginner", "durationSec": 420, "sample": False, "total": 4,
                         "passed": 4, "hintsUsed": 1, "mastery": "solid", "confidence": None, "score": None}
                        for i, t in enumerate(["Spot an AI voice or UPI scam", "Spoken English: syllables and stress", "Baby speech: first words", "Debug p99 latency in a RAG agent"])]
            # seed from a page that runs no app code, or the app would write its own in-memory history over the seed
            await p.goto(f"{base}/health", 0.5)
            await p.js(f"localStorage.setItem('stepcheck_history_v1', JSON.stringify({{v:1,sessions:{json.dumps(sessions)}}}))")
            await p.goto(f"{base}/history?mock=1", 2.0)
            await p.shot("05-history-tools.png", full=True)

            # 06 mobile lesson
            await p.size(MOBILE)
            await p.goto(home, 2.0)
            await p.js("loadSampleBreakdown()", 2.0)
            await p.js(SCROLL_TO_STAGE, 0.6)
            await p.shot("06-mobile-lesson.png")
    finally:
        chrome.terminate()
        shutil.rmtree(prof, ignore_errors=True)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--base", default="http://localhost:8000")
    args = ap.parse_args()
    try:
        urllib.request.urlopen(args.base + "/health", timeout=5)
    except Exception:
        sys.exit(f"Start the app first: GEMINI_API_KEY=placeholder TRUSTED_PROXY_HOPS=0 uvicorn main:app --port 8000 ({args.base} is not reachable)")
    asyncio.run(run(args.base.rstrip("/")))
