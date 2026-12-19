import pytest
from pydantic import ValidationError

import schemas
from schemas import AnalyzeRequest, AnalyzeResponse, CheckStepRequest, Drill, Step


def test_request_rejects_html_unknown_fields_and_empty():
    with pytest.raises(ValidationError):
        AnalyzeRequest(text="<script>alert(1)</script>")
    with pytest.raises(ValidationError):
        AnalyzeRequest(text="ok", evil=True)
    with pytest.raises(ValidationError):
        AnalyzeRequest(text="   ")
    with pytest.raises(ValidationError):
        AnalyzeRequest(text="ok", audience="admin")
    with pytest.raises(ValidationError):
        AnalyzeRequest(text="ok", depth="godlike")
    with pytest.raises(ValidationError):
        AnalyzeRequest(text="ok", minutes=0)


def test_maths_with_angle_brackets_is_allowed():
    assert AnalyzeRequest(text="solve x < 5 and y > 3, then x^2 - 5x + 6 <= 0").text


def test_check_step_hint_may_have_empty_attempt():
    assert CheckStepRequest(topic="t", milestone_id=1, milestone_title="m", request_hint=True).attempt == ""


def test_text_fields_are_clipped_and_stripped_of_markup():
    class M(schemas._Response):
        t: schemas._text(10)
    assert M(t="<b>hello</b>   world and more").t == "hello worl"
    assert M(t=None).t == ""


def test_drill_requires_exactly_one_correct():
    with pytest.raises(ValidationError):
        Drill(q="q", opts=[{"l": "a", "ok": True}, {"l": "b", "ok": True}])
    ok = Drill(q="q", opts=[{"l": "a", "ok": True}, {"l": "b", "ok": False}])
    assert sum(o.ok for o in ok.opts) == 1


def test_step_tag_and_icon_are_normalized():
    f = lambda **kw: Step.model_validate({"title": "t", "goal": "g", **kw}).model_dump(include={"tag", "icon"})
    assert f(tag="Red Flag", icon="banana") == {"tag": "flag", "icon": "siren"}
    assert f(tag="???") == {"tag": "concept", "icon": "lightbulb"}
    assert f(tag="safe", icon="rocket") == {"tag": "safe", "icon": "rocket"}
    assert f(tag="safe_action") == {"tag": "safe", "icon": "shield"}


def test_depth_and_step_count_mapping():
    assert schemas.resolve_depth("pro", "citizen") == "pro"
    assert [schemas.resolve_depth(None, a) for a in ("citizen", "student", "engineer", None)] == \
        ["beginner", "task_ready", "pro", "task_ready"]
    assert [schemas.step_count(m) for m in (5, 15, 30, 60)] == [3, 4, 5, 5]


def _analysis(**over):
    base = {
        "topic_title": "T", "mermaid_code": "x", "teach_back_prompt": "p",
        "steps": [{"title": f"m{i}", "goal": "g", "node_ids": ["B_1", "B-1", "C"]} for i in range(4)],
    }
    base.update(over)
    return base


def test_analysis_renumbers_steps_and_cleans_node_ids():
    r = AnalyzeResponse.model_validate(_analysis())
    assert [s.id for s in r.steps] == [1, 2, 3, 4]
    assert r.steps[0].node_ids == ["B1", "C"]


def test_analysis_needs_three_steps_with_goals():
    with pytest.raises(ValidationError):
        AnalyzeResponse.model_validate(_analysis(steps=_analysis()["steps"][:2]))
    bad = _analysis()
    bad["steps"][0]["goal"] = ""
    with pytest.raises(ValidationError):
        AnalyzeResponse.model_validate(bad)


def test_bad_drill_is_dropped_not_fatal():
    data = _analysis()
    data["steps"][0]["drill"] = {"q": "q", "opts": []}
    assert AnalyzeResponse.model_validate(data).steps[0].drill is None


def test_empty_clarity_becomes_none():
    assert AnalyzeResponse.model_validate(_analysis(clarity_check={"question": " "})).clarity_check is None


def test_prompt_lab_parser_canonicalizes_and_builds_gold_prompt():
    raw = {"garbage_score": 20, "gold_score": 10, "weaknesses": ["<i>Vague</i>", ""],
           "sections": [{"tag": "[output format]", "body": "Steps"}, {"tag": "role", "body": "Advisor\n\n  line2"},
                        {"tag": "TASK", "body": "Do <b>it</b>"}, {"tag": "TASK", "body": "dup"},
                        {"tag": "BOGUS", "body": "x"}, {"tag": "CONTEXT", "body": ""}]}
    r = schemas.parse_prompt_lab(raw, "my idea")
    assert [s.tag for s in r.sections] == ["[ROLE]", "[TASK]", "[OUTPUT FORMAT]"]
    assert r.sections[0].body == "Advisor\nline2" and r.sections[1].body == "Do it"
    assert r.garbage_prompt == "my idea" and r.gold_score >= r.garbage_score + 5
    assert r.weaknesses == ["Vague"]
    assert r.gold_prompt == "[ROLE]\nAdvisor\nline2\n\n[TASK]\nDo it\n\n[OUTPUT FORMAT]\nSteps"


def test_prompt_lab_parser_rejects_thin_output():
    with pytest.raises(ValueError):
        schemas.parse_prompt_lab({"sections": [{"tag": "ROLE", "body": "x"}, {"tag": "CONTEXT", "body": "y"},
                                               {"tag": "OUTPUT FORMAT", "body": "z"}]}, "i")   # no TASK
    with pytest.raises(ValueError):
        schemas.parse_prompt_lab({"sections": []}, "i")


def test_parse_teach_back_fills_every_milestone_and_clamps():
    raw = {"correct": True, "score": 99, "feedback": "<i>nice</i>",
           "radar": [{"milestone_id": 2, "status": "nonsense", "note": "n"},
                     {"milestone_id": 77, "status": "solid"},
                     {"milestone_id": 1, "status": "solid", "note": "ok"}],
           "misconception": {"milestone_id": 3, "title": "Wrong", "detail": "Because."}}
    r = schemas.parse_teach_back(raw, [1, 2, 3])
    assert r.score == 5 and r.feedback == "nice"
    assert [(x.milestone_id, x.status) for x in r.radar] == [(1, "solid"), (2, "gap"), (3, "misconception")]
    assert r.correct and not r.mastered          # a misconception blocks mastery


def test_parse_teach_back_reassigns_unknown_misconception_milestone():
    raw = {"correct": False, "score": 2, "radar": [{"milestone_id": 1, "status": "misconception"}],
           "misconception": {"milestone_id": 42, "title": "t", "detail": "d"}}
    assert schemas.parse_teach_back(raw, [1, 2]).misconception.milestone_id == 1


def test_parsers_reject_non_objects_and_missing_flags():
    with pytest.raises(ValueError):
        schemas.parse_check_step([1])
    with pytest.raises(ValueError):
        schemas.parse_check_step({"feedback": "x"})
    with pytest.raises(ValueError):
        schemas.parse_hint({"hint": ""})
    r = schemas.parse_check_step({"passed": True, "needs_micro_drill": True, "feedback": "f"})
    assert r.needs_micro_drill is False


# ---------------------------------------------------------------------------
# Go Deeper resources
# ---------------------------------------------------------------------------
from services.gemini_client import GroundingInfo


@pytest.mark.parametrize("url", [
    "http://example.com/a", "javascript:alert(1)", "https://user:pw@example.com/", "https://example.com:8443/",
    "https://127.0.0.1/x", "https://[::1]/x", "https://localhost/x", "https://intranet/x", "https://a.internal/x",
    "https://vertexaisearch.cloud.google.com/grounding-api-redirect/x", "https://ex ample.com/", "", None, 5,
    "https://example.com/" + "a" * 600, "https://example.com/\nx",
])
def test_unsafe_urls_are_rejected(url):
    assert schemas.safe_resource_url(url) is None


def test_safe_urls_are_normalized():
    assert schemas.safe_resource_url(" https://WWW.Example.com/a?b=1#frag ") == "https://www.example.com/a?b=1"
    assert schemas.safe_resource_url("https://example.com") == "https://example.com/"


def _g(*domains):
    return GroundingInfo(domains=set(domains), queries=["q"], suggestions_html="<b>s</b>")


def _items(*pairs):
    return {"resources": [{"title": t, "type": k, "url": u, "source": "s", "why_it_fits": "w"} for t, k, u in pairs]}


def test_resources_keep_only_grounded_hosts_and_matching_types():
    raw = _items(("Vid", "video", "https://www.youtube.com/watch?v=1"),
                 ("Art", "docs", "https://docs.python.org/3/"),
                 ("Fake", "article", "https://evil.example/x"),
                 ("Video on a blog", "youtube", "https://docs.python.org/v"),
                 ("Article on YT", "article", "https://youtube.com/watch?v=2"))
    r = schemas.parse_resources(raw, _g("youtube.com", "python.org"), include_paid=False, preferred_format="all")
    assert [(x.title, x.type) for x in r.resources] == [("Vid", "youtube"), ("Art", "article")]
    assert r.search_suggestions_html == "<b>s</b>" and r.queries == ["q"]


def test_resources_apply_paid_and_format_filters_and_dedupe():
    raw = _items(("Free", "article", "https://a.org/x"), ("Free again", "article", "https://a.org/x/"),
                 ("Paid", "course", "https://www.udemy.com/c"), ("Book", "book", "https://a.org/book"))
    g = _g("a.org", "udemy.com")
    free = schemas.parse_resources(raw, g, include_paid=False, preferred_format="all")
    assert [x.title for x in free.resources] == ["Free", "Book"]
    paid = schemas.parse_resources(raw, g, include_paid=True, preferred_format="all")
    assert any(x.title == "Paid" and x.is_paid for x in paid.resources)       # udemy is paid even if the model said free
    books = schemas.parse_resources(raw, g, include_paid=True, preferred_format="book")
    assert [x.title for x in books.resources] == ["Book"]


def test_resources_refuse_ungrounded_or_empty_output():
    raw = _items(("A", "article", "https://a.org/x"))
    with pytest.raises(ValueError):
        schemas.parse_resources(raw, _g(), include_paid=False, preferred_format="all")        # no grounding at all
    with pytest.raises(ValueError):
        schemas.parse_resources(raw, _g("b.org"), include_paid=False, preferred_format="all") # nothing survives
    with pytest.raises(ValueError):
        schemas.parse_resources("nope", _g("a.org"), include_paid=False, preferred_format="all")


def test_resources_clean_markup_and_cap_at_six():
    raw = _items(*[(f"<b>T{i}</b>", "article", f"https://a.org/{i}") for i in range(9)])
    r = schemas.parse_resources(raw, _g("a.org"), include_paid=False, preferred_format="all")
    assert len(r.resources) == 6 and r.resources[0].title == "T0"


def test_resources_request_validation():
    from schemas import ResourcesRequest
    assert ResourcesRequest(topic="UPI scams").preferred_format == "all"
    for bad in ({"topic": ""}, {"topic": "<b>x</b>"}, {"topic": "x", "preferred_format": "podcast"},
                {"topic": "x", "duration_minutes": 0}, {"topic": "x", "depth_level": "god"}, {"topic": "x", "nope": 1}):
        with pytest.raises(ValidationError):
            ResourcesRequest(**bad)
