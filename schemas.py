"""Strict Pydantic v2 contracts for stepcheck.dev.

Two directions, two postures:

* **Requests** come from the browser and are validated strictly
  (``extra="forbid"``, length caps, HTML-tag rejection).
* **Responses** are built from Gemini output, which is never trusted: every
  field is coerced, stripped of markup, clipped, and defaulted so the client
  always receives a well-formed object (or the call fails with a clean 502).
"""
from __future__ import annotations

import ipaddress
import random
import re
from urllib.parse import urlsplit, urlunsplit
from typing import Annotated, Any, Literal, Optional

from pydantic import (
    AfterValidator,
    BaseModel,
    BeforeValidator,
    ConfigDict,
    Field,
    ValidationError,
    field_validator,
    model_validator,
)

Audience = Literal["citizen", "student", "pro", "engineer"]
Depth = Literal["beginner", "task_ready", "pro"]
StepTag = Literal["trick", "flag", "safe", "concept"]
StepIcon = Literal["scammer", "siren", "shield", "lightbulb", "magnifier", "rocket"]
RadarStatus = Literal["solid", "gap", "misconception"]

MAX_IMAGE_B64_CHARS = 12 * 1024 * 1024  # base64 of ~9 MB; decoded size is re-checked

_DEPTH_FOR_AUDIENCE = {"citizen": "beginner", "student": "task_ready", "pro": "pro", "engineer": "pro"}


def resolve_depth(depth: Optional[str], audience: Optional[str]) -> str:
    """Depth wins; the legacy audience field maps onto it for older clients."""
    return depth or _DEPTH_FOR_AUDIENCE.get(audience or "", "task_ready")


def step_count(minutes: int) -> int:
    """5 min -> 3 steps, 15 min -> 4 steps, 30+ min -> 5 steps (matches the frontend)."""
    return 3 if minutes <= 5 else 5 if minutes >= 30 else 4


# Matches things an HTML parser would treat as a tag (<b>, </div>, <!--), but not
# maths such as "x < 5 and y > 3".
_TAG_RE = re.compile(r"</?[A-Za-z!][^>]*>")
_WS_RE = re.compile(r"\s+")


# ---------------------------------------------------------------------------
# Request side (strict)
# ---------------------------------------------------------------------------

def _reject_tags(value: str) -> str:
    if _TAG_RE.search(value):
        raise ValueError("HTML is not permitted")
    return value


SafeText = Annotated[str, AfterValidator(_reject_tags)]


class _Request(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class AnalyzeRequest(_Request):
    text: SafeText = Field(min_length=1, max_length=4_000)
    image_b64: Optional[str] = Field(default=None, max_length=MAX_IMAGE_B64_CHARS)
    audience: Optional[Audience] = None
    depth: Optional[Depth] = None
    minutes: int = Field(default=15, ge=1, le=120)
    clarification: Optional[SafeText] = Field(default=None, min_length=1, max_length=500)


class CheckStepRequest(_Request):
    topic: SafeText = Field(min_length=1, max_length=200)
    audience: Optional[Audience] = None
    depth: Optional[Depth] = None
    milestone_id: int = Field(ge=1, le=6)
    milestone_title: SafeText = Field(min_length=1, max_length=200)
    milestone_goal: SafeText = Field(default="", max_length=600)
    attempt: SafeText = Field(default="", max_length=1_000)
    request_hint: bool = False


class MilestoneRef(_Request):
    id: int = Field(ge=1, le=6)
    title: SafeText = Field(min_length=1, max_length=200)
    description: SafeText = Field(default="", max_length=600)


class TeachBackRequest(_Request):
    topic: SafeText = Field(min_length=1, max_length=200)
    audience: Optional[Audience] = None
    depth: Optional[Depth] = None
    teach_back_prompt: SafeText = Field(default="", max_length=400)
    response: SafeText = Field(min_length=1, max_length=1_000)
    milestones: list[MilestoneRef] = Field(default_factory=list, max_length=6)


class PromptLabRequest(_Request):
    idea: SafeText = Field(min_length=1, max_length=1_000)
    role: SafeText = Field(default="Domain Specialist", min_length=1, max_length=80)
    depth: SafeText = Field(default="Task-Ready", max_length=20)
    format: SafeText = Field(default="Visual Steps", max_length=40)
    tone: SafeText = Field(default="Simple English", max_length=40)
    guardrails: list[Annotated[SafeText, Field(max_length=100)]] = Field(default_factory=list, max_length=6)


# ---------------------------------------------------------------------------
# Response side (tolerant: coerce, never trust)
# ---------------------------------------------------------------------------

def _plain(limit: int) -> BeforeValidator:
    """Coerce to a single-line, markup-free string of at most ``limit`` chars."""
    def clean(value: Any) -> str:
        if value is None:
            return ""
        text = _WS_RE.sub(" ", _TAG_RE.sub("", str(value))).strip()
        return text[:limit]
    return BeforeValidator(clean)


def _text(limit: int):
    return Annotated[str, _plain(limit)]


class _Response(BaseModel):
    model_config = ConfigDict(extra="ignore")


class DrillOption(_Response):
    l: _text(140) = ""
    ok: bool = False


class Drill(_Response):
    q: _text(200)
    opts: list[DrillOption]
    exp: _text(260) = ""

    @field_validator("opts")
    @classmethod
    def _one_correct(cls, opts: list[DrillOption]) -> list[DrillOption]:
        opts = [o for o in opts if o.l][:4]
        if len(opts) < 2 or sum(o.ok for o in opts) != 1:
            raise ValueError("drill needs 2+ options and exactly one correct")
        random.shuffle(opts)  # models love putting the right answer first
        return opts


_TAG_ALIASES = {
    "red_flag": "flag", "redflag": "flag", "warning": "flag", "pitfall": "flag",
    "safe_action": "safe", "action": "safe", "defense": "safe",
    "scam": "trick", "attack": "trick", "myth": "trick",
}
_ICONS = ("scammer", "siren", "shield", "lightbulb", "magnifier", "rocket")
_DEFAULT_ICON = {"trick": "scammer", "flag": "siren", "safe": "shield", "concept": "lightbulb"}


class Step(_Response):
    id: int = 0
    tag: StepTag = "concept"
    icon: StepIcon = "lightbulb"
    title: _text(90)
    summary: _text(240) = ""
    goal: _text(320)
    hint: _text(260) = ""
    node_ids: list[str] = Field(default_factory=list)
    drill: Optional[Drill] = None

    @model_validator(mode="before")
    @classmethod
    def _tag_and_icon(cls, data: Any) -> Any:
        """Unknown tags become "concept"; a missing/unknown icon follows the tag."""
        if not isinstance(data, dict):
            return data
        data = dict(data)
        tag = re.sub(r"[\s-]+", "_", str(data.get("tag") or "").strip().lower())
        tag = _TAG_ALIASES.get(tag, tag)
        tag = tag if tag in _DEFAULT_ICON else "concept"
        icon = str(data.get("icon") or "").strip().lower()
        data["tag"] = tag
        data["icon"] = icon if icon in _ICONS else _DEFAULT_ICON[tag]
        return data

    @field_validator("node_ids", mode="before")
    @classmethod
    def _clean_ids(cls, value: Any) -> list[str]:
        if not isinstance(value, list):
            return []
        seen: dict[str, None] = {}
        for item in value:
            cleaned = re.sub(r"[^A-Za-z0-9]", "", str(item))
            if cleaned:
                seen[cleaned] = None
        return list(seen)[:10]

    @field_validator("drill", mode="wrap")
    @classmethod
    def _drop_bad_drill(cls, value: Any, handler) -> Optional[Drill]:
        # A malformed drill is optional garnish: drop it rather than fail the map.
        try:
            return handler(value)
        except ValidationError:
            return None


class ClarityCheck(_Response):
    question: _text(220)


class AnalyzeResponse(_Response):
    topic_title: _text(90)
    clarity_check: Optional[ClarityCheck] = None
    steps: list[Step] = Field(min_length=3, max_length=5)
    teach_back_prompt: _text(260)
    mermaid_code: str = ""

    @field_validator("clarity_check", mode="wrap")
    @classmethod
    def _drop_empty_clarity(cls, value: Any, handler) -> Optional[ClarityCheck]:
        try:
            result = handler(value)
        except ValidationError:
            return None
        return result if result and result.question else None

    @field_validator("steps")
    @classmethod
    def _renumber(cls, steps: list[Step]) -> list[Step]:
        for i, step in enumerate(steps, start=1):
            step.id = i
            if not step.title or not step.goal:
                raise ValueError("step needs a title and goal")
        return steps


class CheckStepResponse(_Response):
    passed: Optional[bool] = None
    needs_micro_drill: bool = False
    feedback: _text(300) = ""
    hint: Optional[_text(300)] = None


class RadarItem(_Response):
    milestone_id: int
    status: RadarStatus = "gap"
    note: _text(240) = ""

    @field_validator("status", mode="before")
    @classmethod
    def _known_status(cls, value: Any) -> str:
        return value if value in ("solid", "gap", "misconception") else "gap"


class Misconception(_Response):
    milestone_id: Optional[int] = None
    title: _text(80) = ""
    detail: _text(260) = ""


class TeachBackResponse(_Response):
    mastered: bool
    correct: bool
    score: int = Field(ge=1, le=5)
    feedback: _text(300) = ""
    radar: list[RadarItem] = Field(default_factory=list)
    misconception: Optional[Misconception] = None


# ---------------------------------------------------------------------------
# Parsers that turn raw model dicts into safe responses
# ---------------------------------------------------------------------------

def _as_dict(raw: Any) -> dict:
    if not isinstance(raw, dict):
        raise ValueError("model output is not a JSON object")
    return raw


def parse_hint(raw: Any) -> CheckStepResponse:
    hint = CheckStepResponse(hint=_as_dict(raw).get("hint")).hint
    if not hint:
        raise ValueError("empty hint")
    return CheckStepResponse(hint=hint)


def parse_check_step(raw: Any) -> CheckStepResponse:
    raw = _as_dict(raw)
    if not isinstance(raw.get("passed"), bool):
        raise ValueError("missing passed flag")
    passed = raw["passed"]
    return CheckStepResponse(
        passed=passed,
        needs_micro_drill=(not passed) and bool(raw.get("needs_micro_drill")),
        feedback=raw.get("feedback"),
    )


def parse_teach_back(raw: Any, milestone_ids: list[int]) -> TeachBackResponse:
    """Normalize a teach-back reply: one radar row per known milestone, in order."""
    raw = _as_dict(raw)
    try:
        score = max(1, min(5, int(raw.get("score", 3))))
    except (TypeError, ValueError):
        score = 3

    by_id: dict[int, RadarItem] = {}
    for item in raw.get("radar") or []:
        if not isinstance(item, dict):
            continue
        try:
            row = RadarItem.model_validate(item)
        except ValidationError:
            continue
        if row.milestone_id in milestone_ids and row.milestone_id not in by_id:
            by_id[row.milestone_id] = row
    radar = [by_id.get(mid) or RadarItem(milestone_id=mid) for mid in milestone_ids]

    misconception: Optional[Misconception] = None
    mis_raw = raw.get("misconception")
    if isinstance(mis_raw, dict):
        try:
            candidate = Misconception.model_validate(mis_raw)
        except ValidationError:
            candidate = None
        if candidate and (candidate.title or candidate.detail):
            if candidate.milestone_id not in milestone_ids:
                candidate.milestone_id = next(
                    (r.milestone_id for r in radar if r.status == "misconception"), None
                )
            misconception = candidate

    # A named misconception must show on the radar, too.
    if misconception and misconception.milestone_id is not None:
        for row in radar:
            if row.milestone_id == misconception.milestone_id:
                row.status = "misconception"
                row.note = row.note or misconception.detail

    correct = bool(raw.get("correct", raw.get("mastered", False)))
    return TeachBackResponse(
        mastered=correct and misconception is None,
        correct=correct,
        score=score,
        feedback=raw.get("feedback"),
        radar=radar,
        misconception=misconception,
    )


# ---------------------------------------------------------------------------
# Prompt Lab
# ---------------------------------------------------------------------------

PROMPT_SECTIONS = ("ROLE", "TASK", "CONTEXT", "CONSTRAINTS", "OUTPUT FORMAT", "EXAMPLES")


def _block(limit: int) -> BeforeValidator:
    """Like ``_plain`` but keeps line breaks (for multi-line prompt sections)."""
    def clean(value: Any) -> str:
        if value is None:
            return ""
        text = _TAG_RE.sub("", str(value)).replace("\r", "")
        lines = [re.sub(r"[ \t]+", " ", ln).strip() for ln in text.split("\n")]
        return "\n".join(ln for ln in lines if ln)[:limit]
    return BeforeValidator(clean)


class PromptSection(_Response):
    tag: str
    body: Annotated[str, _block(700)]


class PromptLabResponse(_Response):
    garbage_prompt: str
    garbage_score: int = Field(ge=0, le=100)
    gold_score: int = Field(ge=0, le=100)
    weaknesses: list[_text(80)] = Field(default_factory=list)
    sections: list[PromptSection] = Field(min_length=3)
    gold_prompt: str


def parse_prompt_lab(raw: Any, idea: str) -> PromptLabResponse:
    """Normalize a Prompt Lab reply into canonical sections plus a server-built gold prompt."""
    raw = _as_dict(raw)

    def score(value: Any, default: int) -> int:
        try:
            return max(0, min(100, int(round(float(value)))))
        except (TypeError, ValueError):
            return default

    found: dict[str, PromptSection] = {}
    for item in raw.get("sections") or []:
        if not isinstance(item, dict):
            continue
        name = re.sub(r"[\[\]:]", "", str(item.get("tag", ""))).strip().upper()
        if name not in PROMPT_SECTIONS or name in found:
            continue
        section = PromptSection(tag=f"[{name}]", body=item.get("body"))
        if section.body:
            found[name] = section
    sections = [found[n] for n in PROMPT_SECTIONS if n in found]
    if len(sections) < 3 or "TASK" not in found:
        raise ValueError("prompt upgrade needs at least TASK plus two more sections")

    garbage = score(raw.get("garbage_score"), 30)
    gold = max(score(raw.get("gold_score"), 90), min(100, garbage + 5))
    weaknesses = [w for w in PromptLabResponse.model_validate(
        {"garbage_prompt": "", "garbage_score": 0, "gold_score": 0, "gold_prompt": "",
         "weaknesses": raw.get("weaknesses") if isinstance(raw.get("weaknesses"), list) else [],
         "sections": [s.model_dump() for s in sections]}).weaknesses if w][:6]
    return PromptLabResponse(
        garbage_prompt=idea,
        garbage_score=garbage,
        gold_score=gold,
        weaknesses=weaknesses,
        sections=sections,
        gold_prompt="\n\n".join(f"{s.tag}\n{s.body}" for s in sections),
    )


# ---------------------------------------------------------------------------
# Go Deeper: curated resources (Google Search grounding)
# ---------------------------------------------------------------------------

ResourceType = Literal["youtube", "article", "book", "course"]
ResourceFormat = Literal["all", "youtube", "article", "book", "course"]

_TYPE_ALIASES = {
    "video": "youtube", "yt": "youtube", "youtube_video": "youtube", "playlist": "youtube",
    "docs": "article", "doc": "article", "documentation": "article", "blog": "article",
    "guide": "article", "tutorial": "article", "page": "article", "website": "article",
    "ebook": "book", "e-book": "book", "textbook": "book",
    "class": "course", "mooc": "course", "lecture": "course",
}
_YOUTUBE_HOSTS = {"youtube.com", "m.youtube.com", "music.youtube.com", "youtu.be"}
_PAID_HOSTS = {"udemy.com", "skillshare.com", "masterclass.com", "pluralsight.com",
               "oreilly.com", "amazon.com", "amazon.in", "audible.com"}
_BLOCKED_HOSTS = {"vertexaisearch.cloud.google.com"}   # grounding redirect wrapper, not a real source


class ResourcesRequest(_Request):
    topic: SafeText = Field(min_length=1, max_length=200)
    audience: Optional[Audience] = None
    depth_level: Optional[Depth] = None
    duration_minutes: int = Field(default=15, ge=1, le=120)
    preferred_format: ResourceFormat = "all"
    include_paid: bool = False


def clean_host(host: str) -> str:
    return host.lower().removeprefix("www.")


def safe_resource_url(raw: Any) -> Optional[str]:
    """Return a normalized https URL, or None if it could be unsafe or is not a public web page."""
    if not isinstance(raw, str):
        return None
    raw = raw.strip()
    if not raw or len(raw) > 500 or re.search(r"[\s\x00-\x1f\x7f]", raw):
        return None
    try:
        parts = urlsplit(raw)
        host = (parts.hostname or "").lower()
        port = parts.port
    except ValueError:
        return None
    if parts.scheme != "https" or not host or parts.username or parts.password or port not in (None, 443):
        return None
    if "." not in host or host in _BLOCKED_HOSTS or host.endswith((".local", ".internal", ".localhost")):
        return None
    try:
        ipaddress.ip_address(host)
        return None                                        # IP literals are never a learning resource
    except ValueError:
        pass
    return urlunsplit(("https", host, parts.path or "/", parts.query, ""))


class Resource(_Response):
    title: _text(140)
    type: ResourceType
    is_paid: bool = False
    source: _text(80) = ""
    url: str
    why_it_fits: _text(200) = ""


class ResourcesResponse(_Response):
    resources: list[Resource] = Field(min_length=1, max_length=6)
    search_suggestions_html: str = ""      # Google's required "Search Suggestions" widget, rendered sandboxed
    queries: list[_text(200)] = Field(default_factory=list)


def _host_is_grounded(host: str, grounded: set[str]) -> bool:
    return any(host == d or host.endswith("." + d) for d in grounded)


def parse_resources(raw: Any, grounding: Any, *, include_paid: bool, preferred_format: str) -> ResourcesResponse:
    """Keep only resources that are real, safe, grounded in Google Search results and wanted.

    A link survives only if its host is one of the domains Google Search actually returned;
    anything the model made up (or wrapped in a redirect) is dropped, never "repaired".
    """
    items = raw.get("resources") if isinstance(raw, dict) else raw
    if not isinstance(items, list):
        raise ValueError("model output has no resource list")
    if not grounding.domains:
        raise ValueError("no grounded sources: refusing to return unverified links")

    kept: list[Resource] = []
    seen: set[str] = set()
    for item in items:
        if not isinstance(item, dict):
            continue
        url = safe_resource_url(item.get("url"))
        if not url:
            continue
        host = clean_host(urlsplit(url).hostname or "")
        if not _host_is_grounded(host, grounding.domains):
            continue
        kind = re.sub(r"[\s-]+", "_", str(item.get("type") or "").strip().lower())
        kind = _TYPE_ALIASES.get(kind, kind)
        if kind not in ("youtube", "article", "book", "course"):
            continue
        if (kind == "youtube") != (host in _YOUTUBE_HOSTS):   # a "video" must be on YouTube and vice versa
            continue
        key = url.rstrip("/")
        if key in seen:
            continue
        paid = bool(item.get("is_paid")) or host in _PAID_HOSTS
        if paid and not include_paid:
            continue
        if preferred_format != "all" and kind != preferred_format:
            continue
        try:
            kept.append(Resource(title=item.get("title"), type=kind, is_paid=paid,
                                 source=item.get("source"), url=url, why_it_fits=item.get("why_it_fits")))
        except ValidationError:
            continue
        if not kept[-1].title:
            kept.pop()
            continue
        seen.add(key)
        if len(kept) == 6:
            break
    if not kept:
        raise ValueError("no usable grounded resources")
    return ResourcesResponse(resources=kept, search_suggestions_html=grounding.suggestions_html,
                             queries=grounding.queries)


# ---------------------------------------------------------------------------
# Optional server text-to-speech
# ---------------------------------------------------------------------------

class TTSRequest(_Request):
    text: SafeText = Field(min_length=1, max_length=2000)   # the tighter TTS_MAX_CHARS limit is applied in the route
    lang: str = Field(default="en-US", pattern=r"^[a-z]{2,3}(-[A-Za-z]{2,4})?$", max_length=10)
    speed: float = Field(default=1.0, ge=0.5, le=2.0)
