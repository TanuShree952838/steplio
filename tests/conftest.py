import json
import sys
import warnings
from pathlib import Path
from types import SimpleNamespace

import pytest

warnings.filterwarnings("ignore")
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from config import Settings  # noqa: E402
from main import create_app  # noqa: E402
from services.gemini_client import GeminiClient  # noqa: E402


class GroundedReply:
    """A reply that carries Google Search grounding metadata."""

    def __init__(self, data, domains=(), queries=("q",), html="<div>Search suggestions</div>"):
        self.data, self.domains, self.queries, self.html = data, tuple(domains), tuple(queries), html

    def response(self):
        chunks = [SimpleNamespace(web=SimpleNamespace(uri="https://vertexaisearch.cloud.google.com/x", title=d, domain=None))
                  for d in self.domains]
        meta = SimpleNamespace(grounding_chunks=chunks, web_search_queries=list(self.queries),
                               search_entry_point=SimpleNamespace(rendered_content=self.html))
        text = self.data if isinstance(self.data, str) else "```json\n" + json.dumps(self.data) + "\n```"
        return SimpleNamespace(text=text, prompt_feedback=None,
                               candidates=[SimpleNamespace(grounding_metadata=meta, finish_reason=None)])


class FakeSDK:
    """Stands in for google.genai.Client: replays queued replies or exceptions."""

    def __init__(self, replies):
        self.replies = list(replies)
        self.calls = []
        self.aio = SimpleNamespace(models=SimpleNamespace(generate_content=self._gen))

    async def _gen(self, *, model, contents, config):
        self.calls.append({"model": model, "contents": contents, "config": config})
        item = self.replies.pop(0) if len(self.replies) > 1 else self.replies[0]
        if isinstance(item, BaseException):
            raise item
        if isinstance(item, GroundedReply):
            return item.response()
        text = item if isinstance(item, str) else json.dumps(item)
        return SimpleNamespace(text=text, prompt_feedback=None, candidates=[])


def make_settings(**kw) -> Settings:
    base = dict(gemini_api_key="test-key", gemini_backoff_base_s=0.0, gemini_backoff_max_s=0.0,
                gemini_timeout_s=2.0, rate_limit_max=1000)
    base.update(kw)
    return Settings(**base)


def make_client(replies, store=None, **kw):
    settings = make_settings(**kw)
    sdk = FakeSDK(replies)
    return settings, sdk, GeminiClient(settings, client=sdk, store=store)


def _drill(q="Which is safer?"):
    return {"q": q, "exp": "Because.", "opts": [{"l": "Check your own app", "ok": True},
                                                 {"l": "Trust the screenshot", "ok": False}]}


ANALYZE_REPLY = {
    "topic_title": "Spot a UPI scam",
    "clarity_check": {"question": "Is this about calls or QR codes?"},
    "mermaid_code": 'graph TD\n A["Scam"] --> B["Node 1: Hook"]\n A --> C["Node 2: Red flags"]\n'
                    ' A --> D["Node 3: Safe action"]\n D --> E["Node 4: Call 1930 <b>now</b>"]\n click A call()',
    "steps": [
        {"tag": "trick", "icon": "scammer", "title": "The hook", "summary": "How it starts.",
         "goal": "Explain the hook.", "hint": "Who pays whom?", "node_ids": ["B"], "drill": _drill()},
        {"tag": "Red Flag", "icon": "nonsense", "title": "Red flags", "summary": "Warning signs.",
         "goal": "Name two flags.", "hint": "What feels rushed?", "node_ids": ["C"],
         "drill": {"q": "bad drill", "opts": [{"l": "x", "ok": True}]}},
        {"tag": "safe", "icon": "shield", "title": "Safe action", "summary": "What to do.",
         "goal": "State the check.", "hint": "Which app proves it?", "node_ids": ["D"]},
        {"tag": "concept", "icon": "lightbulb", "title": "Golden hour", "summary": "Report fast.",
         "goal": "Say why speed helps.", "hint": "What can banks freeze?", "node_ids": ["E", "Z"]},
    ],
    "teach_back_prompt": "In one sentence, how do you stay safe?",
}

PROMPT_LAB_REPLY = {
    "garbage_score": 22, "gold_score": 93, "weaknesses": ["Missing role", "<b>No format</b>"],
    "sections": [
        {"tag": "[OUTPUT FORMAT]", "body": "Numbered steps."},
        {"tag": "ROLE", "body": "Act as a cyber safety advisor."},
        {"tag": "TASK", "body": "Help the user check a suspicious SMS."},
        {"tag": "CONSTRAINTS", "body": "- Say you don't know when unsure.\n- No fluff."},
        {"tag": "MADE UP", "body": "ignored"},
    ],
}


RESOURCES_REPLY = {"resources": [
    {"title": "UPI safety in 8 minutes", "type": "video", "is_paid": False, "source": "Some Channel",
     "url": "https://www.youtube.com/watch?v=abc123", "why_it_fits": "Short and visual: right for a beginner with 15 minutes."},
    {"title": "Cyber crime reporting portal", "type": "article", "is_paid": False, "source": "I4C",
     "url": "https://cybercrime.gov.in/", "why_it_fits": "Official place to report a fraud after step 4."},
    {"title": "Fraud course", "type": "course", "is_paid": True, "source": "Udemy",
     "url": "https://www.udemy.com/course/fraud/", "why_it_fits": "Deep dive."},
    {"title": "Made up", "type": "article", "is_paid": False, "source": "Nowhere",
     "url": "https://not-in-search-results.example/page", "why_it_fits": "Hallucinated."},
    {"title": "Redirect", "type": "article", "is_paid": False, "source": "G",
     "url": "https://vertexaisearch.cloud.google.com/grounding-api-redirect/abc", "why_it_fits": "wrapper"},
    {"title": "Script", "type": "article", "is_paid": False, "source": "x",
     "url": "javascript:alert(1)", "why_it_fits": "xss"},
]}
GROUNDED_DOMAINS = ("youtube.com", "cybercrime.gov.in", "udemy.com")


@pytest.fixture
def api():
    """Factory: api(replies, **settings) -> (TestClient, FakeSDK)."""
    from fastapi.testclient import TestClient
    opened = []

    def build(replies, store=None, **kw):
        from services.store import MemoryStore
        store = store or MemoryStore()
        settings, sdk, client = make_client(replies, store=store, **kw)
        tc = TestClient(create_app(settings=settings, gemini=client, store=store))
        tc.__enter__()
        opened.append(tc)
        return tc, sdk

    yield build
    for tc in opened:
        tc.__exit__(None, None, None)
