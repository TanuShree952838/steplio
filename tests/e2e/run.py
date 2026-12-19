"""Runs a browser script against the app in headless Chrome and returns its JSON result.

    python tests/e2e/run.py            # prints the lesson-flow measurements

Needs Chrome or Chromium (set CHROME to a binary path if it is not found)."""
from __future__ import annotations

import html
import json
import os
import re
import shutil
import socket
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent
CANDIDATES = ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "google-chrome", "google-chrome-stable", "chromium", "chromium-browser"]


def find_chrome() -> str | None:
    env = os.environ.get("CHROME")
    if env and (Path(env).exists() or shutil.which(env)):
        return env
    for c in CANDIDATES:
        if Path(c).exists() or shutil.which(c):
            return c
    return None


def free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def run_script(script: Path, window: str = "1280,900", budget_ms: int = 60000) -> dict:
    chrome = find_chrome()
    if not chrome:
        raise RuntimeError("Chrome not found")
    port = free_port()
    server = subprocess.Popen([sys.executable, "-W", "ignore", str(HERE / "server.py"), str(script), str(port)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        for _ in range(60):
            try:
                urllib.request.urlopen(f"http://127.0.0.1:{port}/health", timeout=1)
                break
            except Exception:
                time.sleep(0.25)
        else:
            raise RuntimeError("test server did not start")
        dom = subprocess.run([chrome, "--headless=new", "--disable-gpu", f"--window-size={window}", f"--virtual-time-budget={budget_ms}", "--dump-dom", f"http://127.0.0.1:{port}/__test"],
                             capture_output=True, text=True, timeout=120).stdout
    finally:
        server.terminate()
        server.wait(timeout=10)
    m = re.search(r'<pre id="RESULT"[^>]*>(.*?)</pre>', dom, re.S)
    if not m:
        raise RuntimeError("the page produced no result")
    return json.loads(html.unescape(m.group(1)))


if __name__ == "__main__":
    print(json.dumps(run_script(HERE / "lesson_flow.js"), indent=2))
