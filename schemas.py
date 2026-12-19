"""Strict Pydantic v2 contracts for Steplio.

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
FLOW_ICONS = ("person", "phone", "bank", "warning", "shield", "check", "bulb", "search", "lock", "clock", "money", "message",
              "qr", "family", "server", "database", "bolt", "book", "mic", "baby", "ear", "repeat", "doctor", "flag", "cross")
FLOW_KINDS = ("start", "step", "warn", "bad", "good")
# Illustration templates for the 3-frame story strip. The browser draws them (static/js/features/story.js);
# the model can only choose a name, never send markup.
SCENE_KEYS = ("idea", "shopkeeper", "caller", "courier", "doorkey", "teacher", "chef", "detective", "garden",
              "family", "music", "robot", "traffic", "library", "mailbox")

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
    reference: SafeText = Field(default="", max_length=900)   # the lesson's own model answer and common mistake, to judge against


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


class FlowNode(_Response):
    """One stop in a step's little animated picture: an icon, a few words, and a mood colour."""
    icon: str = "bulb"
    label: _text(30)
    kind: str = "step"

    @field_validator("icon", mode="before")
    @classmethod
    def _known_icon(cls, value: Any) -> str:
        v = str(value or "").strip().lower()
        return v if v in FLOW_ICONS else "bulb"

    @field_validator("kind", mode="before")
    @classmethod
    def _known_kind(cls, value: Any) -> str:
        v = str(value or "").strip().lower()
        return v if v in FLOW_KINDS else "step"


class StoryFrame(_Response):
    """One picture of the story strip: setup, turning point, moral."""
    title: _text(48) = ""
    metaphor: _text(170)
    svg_scene: str = "idea"
    caption: _text(150) = ""

    @field_validator("svg_scene", mode="before")
    @classmethod
    def _known_scene(cls, value: Any) -> str:
        v = str(value or "").strip().lower()
        return v if v in SCENE_KEYS else "idea"


class AIPlan(_Response):
    """A short, honest summary of how the lesson was designed (shown in "How AI approached this")."""
    steps: list[_text(150)] = Field(default_factory=list)
    tradeoff: _text(320) = ""
    pitch_30s: _text(340) = ""

    @field_validator("steps", mode="before")
    @classmethod
    def _tidy_steps(cls, value: Any) -> list[str]:
        if not isinstance(value, list):
            return []
        return [str(x) for x in value if isinstance(x, (str, int, float)) and str(x).strip()][:6]


def _tidy_ai_plan(value: Any) -> Optional[AIPlan]:
    # Optional garnish: a plan needs at least two steps and a pitch, otherwise it is dropped (never fails the lesson).
    try:
        plan = AIPlan.model_validate(value)
    except ValidationError:
        return None
    return plan if len(plan.steps) >= 2 and plan.pitch_30s else None


STEP_MODES = ("teach_first", "scenario_star")


class MiniArticle(_Response):
    """The short read that comes BEFORE any question: a headline, 2-3 tight paragraphs, optional key bullets.
    Paragraphs may mark key terms as **bold**; the browser turns only that marker into <strong> after escaping."""
    headline: _text(90) = ""
    paragraphs: list[_text(640)] = Field(default_factory=list)
    bullets: list[_text(140)] = Field(default_factory=list)

    @field_validator("paragraphs", "bullets", mode="before")
    @classmethod
    def _tidy_lists(cls, value: Any) -> list[str]:
        if not isinstance(value, list):
            return []
        return [str(x) for x in value if isinstance(x, (str, int, float)) and str(x).strip()][:4]

    @model_validator(mode="after")
    def _limits(self) -> "MiniArticle":
        self.paragraphs = self.paragraphs[:3]
        return self


class SituationOption(_Response):
    text: _text(180) = ""
    ok: bool = False
    why: _text(320) = ""              # why this choice works or fails, tied to the scenario


class Situation(_Response):
    """STAR-style opener: Situation (context), Task (dilemma), Action options."""
    context: _text(380) = ""
    dilemma: _text(240) = ""
    options: list[SituationOption] = Field(default_factory=list)

    @field_validator("options", mode="wrap")
    @classmethod
    def _tidy_options(cls, value: Any, handler) -> list[SituationOption]:
        if not isinstance(value, list):
            return []
        out: list[SituationOption] = []
        for item in value[:4]:
            try:
                o = SituationOption.model_validate(item)
            except ValidationError:
                continue
            if o.text:
                out.append(o)
        return out


class TheoryVsPractice(_Response):
    rule_name: _text(80) = ""
    in_theory: _text(360) = ""        # "In textbooks / system design this is called ..."
    in_practice: _text(360) = ""      # "On the job / in real life people just say ..."


class CheckOption(_Response):
    text: _text(200) = ""
    ok: bool = True                   # rubric points are all "ok"
    why: _text(320) = ""


class CheckSpec(_Response):
    question: _text(320) = ""
    options_or_rubric: list[CheckOption] = Field(default_factory=list)   # choices, or the points a good answer covers
    correct_explanation: _text(480) = ""
    common_mistake_explanation: _text(480) = ""

    @field_validator("options_or_rubric", mode="before")
    @classmethod
    def _tidy_rubric(cls, value: Any) -> list[Any]:
        if isinstance(value, str):
            value = [value]
        if not isinstance(value, list):
            return []
        out: list[Any] = []
        for item in value[:4]:
            if isinstance(item, str) and item.strip():
                out.append({"text": item, "ok": True})
            elif isinstance(item, dict):
                out.append(item)
        return out


class Step(_Response):
    id: int = 0
    tag: StepTag = "concept"
    icon: StepIcon = "lightbulb"
    title: _text(90)
    summary: _text(240) = ""
    goal: _text(320) = ""
    hint: _text(260) = ""
    # Teach, show, try: the explanation comes before the question.
    concept: _text(560) = ""          # 2-3 plain sentences
    analogy: _text(260) = ""          # one real-world comparison
    key_point: _text(170) = ""        # the one line to remember
    visual_flow: list[FlowNode] = Field(default_factory=list)
    hints: list[_text(260)] = Field(default_factory=list)      # three tiers: nudge, clue, walkthrough
    explain: _text(520) = ""          # shown only when the learner asks for the answer
    # Two ways to teach: "teach_first" (short article, picture, then a check) or "scenario_star" (a situation, a choice,
    # then the reveal of the rule). Every step has a read or a situation BEFORE its question.
    mode: str = "teach_first"
    mini_article: Optional[MiniArticle] = None
    situation: Optional[Situation] = None
    theory_vs_practice: Optional[TheoryVsPractice] = None
    check: Optional[CheckSpec] = None
    node_ids: list[str] = Field(default_factory=list)
    drill: Optional[Drill] = None

    @field_validator("mode", mode="before")
    @classmethod
    def _known_mode(cls, value: Any) -> str:
        v = str(value or "").strip().lower()
        return v if v in STEP_MODES else "teach_first"

    @field_validator("mini_article", "situation", "theory_vs_practice", "check", mode="wrap")
    @classmethod
    def _optional_block(cls, value: Any, handler):
        # Garnish never fails the lesson: a block that does not parse is dropped and rebuilt or hidden.
        if value is None:
            return None
        try:
            return handler(value)
        except ValidationError:
            return None

    @field_validator("visual_flow", mode="wrap")
    @classmethod
    def _tidy_flow(cls, value: Any, handler) -> list[FlowNode]:
        # A picture is garnish: keep the nodes that parse, need 2 to 4, otherwise show none.
        if not isinstance(value, list):
            return []
        nodes: list[FlowNode] = []
        for item in value[:4]:
            try:
                node = FlowNode.model_validate(item)
            except ValidationError:
                continue
            if node.label:
                nodes.append(node)
        return nodes if len(nodes) >= 2 else []

    @field_validator("hints", mode="before")
    @classmethod
    def _tidy_hints(cls, value: Any) -> list[str]:
        if not isinstance(value, list):
            return []
        return [str(h) for h in value if isinstance(h, (str, int, float)) and str(h).strip()][:3]

    @model_validator(mode="after")
    def _backfill(self) -> "Step":
        # --- teaching blocks: make every step complete, whichever fields the model filled in ---
        art = self.mini_article
        if art is not None and not art.paragraphs:
            art = self.mini_article = None
        if not self.concept and art is None and self.summary:
            self.concept = self.summary
        if art is None and (self.concept or self.analogy):
            paras = [p for p in (self.concept, self.analogy) if p]
            self.mini_article = MiniArticle(headline=self.title, paragraphs=paras, bullets=[self.key_point] if self.key_point else [])
        elif art is not None:
            if not art.headline:
                art.headline = self.title
            if not self.concept:
                self.concept = art.paragraphs[0]
        sit = self.situation
        if sit is not None and not (sit.context and len(sit.options) >= 2 and any(o.ok for o in sit.options) and any(not o.ok for o in sit.options)):
            sit = self.situation = None
        if self.mode == "scenario_star" and sit is None:
            self.mode = "teach_first"                 # a scenario without a usable situation falls back to the article
        tvp = self.theory_vs_practice
        if tvp is not None and not (tvp.rule_name and tvp.in_theory and tvp.in_practice):
            self.theory_vs_practice = None
        chk = self.check
        if chk is not None and not chk.question and not self.goal:
            chk = self.check = None
        if chk is not None:
            if not chk.question:
                chk.question = self.goal
            if not self.goal:
                self.goal = chk.question
            if not self.explain and chk.correct_explanation:
                self.explain = chk.correct_explanation
        elif self.goal:
            self.check = CheckSpec(question=self.goal, correct_explanation=self.explain)
        if not self.hints and self.hint:
            self.hints = [self.hint]
        if not self.hint and self.hints:
            self.hint = self.hints[0]
        if not self.concept:
            self.concept = self.summary
        return self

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
    story_frames: list[StoryFrame] = Field(default_factory=list)     # exactly 3 or none
    ai_plan: Optional[AIPlan] = None

    @field_validator("story_frames", mode="wrap")
    @classmethod
    def _tidy_story(cls, value: Any, handler) -> list[StoryFrame]:
        if not isinstance(value, list):
            return []
        frames: list[StoryFrame] = []
        for item in value[:3]:
            try:
                f = StoryFrame.model_validate(item)
            except ValidationError:
                return []
            if f.metaphor:
                frames.append(f)
        return frames if len(frames) == 3 else []

    @field_validator("ai_plan", mode="before")
    @classmethod
    def _plan(cls, value: Any) -> Optional[AIPlan]:
        return _tidy_ai_plan(value) if value is not None else None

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
    feedback: _text(420) = ""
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
    ai_plan: Optional[AIPlan] = None

    @field_validator("ai_plan", mode="before")
    @classmethod
    def _plan(cls, value: Any) -> Optional[AIPlan]:
        return _tidy_ai_plan(value) if value is not None else None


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
        ai_plan=raw.get("ai_plan"),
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
    pitch: float = Field(default=1.0, ge=0.5, le=1.5)      # the tone preset; providers that cannot set pitch ignore it
