"""A throwaway server for the browser tests: the real app with a scripted fake Gemini, plus /__test which serves the
page with one extra script (argv[1]) appended. Usage: python tests/e2e/server.py <script.js> <port>"""
import json, sys, warnings
from pathlib import Path
warnings.filterwarnings("ignore")
ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT)); sys.path.insert(0, str(ROOT / "tests"))
from types import SimpleNamespace
import uvicorn
from fastapi.responses import HTMLResponse
from conftest import ANALYZE_REPLY, PROMPT_LAB_REPLY, RESOURCES_REPLY, GROUNDED_DOMAINS, GroundedReply, make_settings
from main import create_app, STATIC_DIR, compose_page
from services.gemini_client import GeminiClient

class Smart:
    n_tb = 0
    n_res = 0
    def __init__(self):
        self.aio = SimpleNamespace(models=SimpleNamespace(generate_content=self.gen))
    async def gen(self, *, model, contents, config):
        sysi, user = config.system_instruction, contents[0]
        if "boom" in user: raise RuntimeError("secret internals")
        if "resource curator" in sysi:
            Smart.n_res += 1
            if Smart.n_res >= 3: raise RuntimeError("search backend down")
            html = '<style>.c{font:12px sans-serif;border:1px solid #ccc;border-radius:12px;padding:6px}</style><div class="c">Google Search suggestions: <a href="https://www.google.com/search?q=upi+scam" target="_blank">upi scam</a></div>'
            return GroundedReply(RESOURCES_REPLY, domains=GROUNDED_DOMAINS, html=html).response()
        if "storyboard of" in sysi:
            d = dict(ANALYZE_REPLY); d["clarity_check"] = None; out = d
        elif "ONE Socratic hint" in sysi:
            out = {"hint": "What bills can you not skip this month?"}
        elif "judge whether" in sysi:
            ok = "good" in user
            ref = "REFERENCE" in user   # the client must send the model answer so feedback can be specific
            out = {"passed": ok, "needs_micro_drill": not ok,
                   "feedback": "Solid." if ok else ("Not yet: you left out the key idea of the reference." if ref else "Reconsider?")}
        elif "Prompt Lab" in sysi:
            out = PROMPT_LAB_REPLY
        else:
            Smart.n_tb += 1
            if Smart.n_tb == 1:
                out = {"correct": False, "score": 2, "feedback": "Check the amber step.",
                   "radar": [{"milestone_id": 1, "status": "solid", "note": "ok"},
                             {"milestone_id": 2, "status": "misconception", "note": "Wrong."},
                             {"milestone_id": 3, "status": "solid", "note": "ok"},
                             {"milestone_id": 4, "status": "gap", "note": "Missing."}],
                   "misconception": {"milestone_id": 2, "title": "Urgency is normal", "detail": "Real banks never rush you."}}
            else:
                out = {"correct": True, "score": 5, "feedback": "Clear.", "radar": [
                    {"milestone_id": i, "status": "solid", "note": "ok"} for i in (1, 2, 3, 4)], "misconception": None}
        return SimpleNamespace(text=json.dumps(out), prompt_feedback=None, candidates=[])

s = make_settings()
app = create_app(settings=s, gemini=GeminiClient(s, client=Smart()))
from fastapi.responses import Response as _R
TESTJS = open(sys.argv[1]).read()
PORT = int(sys.argv[2]) if len(sys.argv) > 2 else 8099


@app.get("/__t.js")
async def tjs():
    return _R(TESTJS, media_type="application/javascript")


@app.get("/__test")
async def t():
    return HTMLResponse(compose_page(STATIC_DIR).replace("</body>", '<script src="/__t.js"></script></body>'))


uvicorn.run(app, host="127.0.0.1", port=PORT, log_level="warning")
