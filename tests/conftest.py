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
        text = item if isinstance(item, str) else json.dumps(item)
        return SimpleNamespace(text=text, prompt_feedback=None, candidates=[])


def make_settings(**kw) -> Settings:
    base = dict(gemini_api_key="test-key", gemini_backoff_base_s=0.0, gemini_backoff_max_s=0.0,
                gemini_timeout_s=2.0, rate_limit_max=1000)
    base.update(kw)
    return Settings(**base)


def make_client(replies, **kw):
    settings = make_settings(**kw)
    sdk = FakeSDK(replies)
    return settings, sdk, GeminiClient(settings, client=sdk)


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


@pytest.fixture
def api():
    """Factory: api(replies, **settings) -> (TestClient, FakeSDK)."""
    from fastapi.testclient import TestClient
    opened = []

    def build(replies, **kw):
        settings, sdk, client = make_client(replies, **kw)
        tc = TestClient(create_app(settings=settings, gemini=client))
        tc.__enter__()
        opened.append(tc)
        return tc, sdk

    yield build
    for tc in opened:
        tc.__exit__(None, None, None)
