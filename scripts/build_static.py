#!/usr/bin/env python3
"""Build a backend-free copy of Steplio (the offline ?mock=1 demo) for any static host: Cloudflare Pages, Netlify, etc.

    python scripts/build_static.py            # writes dist-static/

Nothing in the app changes: the page is composed exactly as main.compose_page does, then three build-time edits are made to
the copy only: demo mode is forced on (so /library or a refresh keeps working), a notice banner is added, and the config
files a host needs for deep links and security headers are written. Live Gemini lessons and the Calendar/.ics tool need the
backend and are not part of this build."""
from __future__ import annotations

import re
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from main import compose_page  # noqa: E402

OUT = ROOT / "dist-static"
REPO = "https://github.com/TanuShree952838/steplio"
BANNER = (
    '<div role="note" style="background:#0b2a5b;color:#fff;font:600 13px/1.4 -apple-system,Helvetica,Arial,sans-serif;'
    'padding:9px 16px;text-align:center">Offline demo with built-in sample lessons. Live Gemini generation ran on Cloud Run '
    f'until the event credits expired. <a href="{REPO}" style="color:#9cc3ff;text-decoration:underline" rel="noopener">Code and '
    "demo video</a></div>"
)
CSP = ("default-src 'self'; script-src 'self' https://cdn.tailwindcss.com https://cdn.jsdelivr.net; "
       "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' data: https://fonts.gstatic.com; "
       "img-src 'self' data: blob:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'")


def main() -> None:
    if OUT.exists():
        shutil.rmtree(OUT)
    shutil.copytree(ROOT / "static", OUT / "static", ignore=shutil.ignore_patterns("partials", "index.html"))
    cfg = OUT / "static/js/core/config.js"
    text = cfg.read_text(encoding="utf-8")
    new, n = re.subn(r"const USE_MOCK_DATA = [^;]+;", "const USE_MOCK_DATA = true;   // static build: no backend", text, count=1)
    assert n == 1, "USE_MOCK_DATA line not found"
    cfg.write_text(new, encoding="utf-8")
    html = compose_page(ROOT / "static")
    html, n = re.subn(r"(<body[^>]*>)", lambda m: m.group(1) + "\n" + BANNER, html, count=1)
    assert n == 1, "<body> not found"
    (OUT / "index.html").write_text(html, encoding="utf-8")
    (OUT / "_redirects").write_text("/*    /index.html   200\n", encoding="utf-8")   # deep links: /library, /history, ...
    (OUT / "_headers").write_text(
        f"/*\n  Content-Security-Policy: {CSP}\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n"
        "  X-Frame-Options: DENY\n", encoding="utf-8")
    files = sum(1 for p in OUT.rglob("*") if p.is_file())
    print(f"wrote {OUT.relative_to(ROOT)}/ ({files} files)")


if __name__ == "__main__":
    main()
