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


# ---------------------------------------------------------------- teach, show, try fields
def _step(**kw):
    base = {"title": "T", "goal": "G", "summary": "Short summary."}
    base.update(kw)
    return schemas.Step.model_validate(base)


def test_step_keeps_the_teaching_fields_and_cleans_them():
    s = _step(concept="Teach <b>this</b>.", analogy="Like a key.", key_point="Remember.", explain="Because.",
              hints=["Nudge", "Clue", "Walkthrough", "extra fourth"],
              visual_flow=[{"icon": "PHONE", "label": "Call <i>in</i>", "kind": "start"}, {"icon": "nonsense", "label": "Stop", "kind": "weird"},
                           {"icon": "check", "label": "Done", "kind": "good"}])
    assert s.concept == "Teach this." and s.hints == ["Nudge", "Clue", "Walkthrough"]
    assert [(n.icon, n.label, n.kind) for n in s.visual_flow] == [("phone", "Call in", "start"), ("bulb", "Stop", "step"), ("check", "Done", "good")]


def test_old_style_steps_still_work_and_are_backfilled():
    s = _step(hint="Old single hint")
    assert s.hints == ["Old single hint"] and s.concept == "Short summary." and s.visual_flow == [] and s.analogy == ""
    assert _step(hints=["First"]).hint == "First"


@pytest.mark.parametrize("flow", ["not a list", [], [{"label": "only one"}], [{"label": ""}, {"label": ""}], [1, 2, 3], None])
def test_unusable_visual_flow_is_dropped_not_fatal(flow):
    assert _step(visual_flow=flow).visual_flow == []


def test_visual_flow_is_capped_at_four_nodes_and_hints_at_three():
    s = _step(visual_flow=[{"label": f"n{i}"} for i in range(9)], hints=[f"h{i}" for i in range(9)])
    assert len(s.visual_flow) == 4 and len(s.hints) == 3


def test_teaching_text_is_length_limited():
    s = _step(concept="x" * 2000, analogy="y" * 2000, explain="z" * 2000, hints=["h" * 2000])
    assert len(s.concept) == 560 and len(s.analogy) == 260 and len(s.explain) == 520 and len(s.hints[0]) == 260


# ---- story strip and "how AI approached this" ----------------------------------------------------------------
from schemas import AnalyzeResponse, PromptLabResponse, SCENE_KEYS, parse_prompt_lab  # noqa: E402


def _lesson(**extra):
    step = {"title": "T", "goal": "G", "concept": "c"}
    return AnalyzeResponse.model_validate({"topic_title": "x", "steps": [step, step, step], "teach_back_prompt": "p", **extra})


def _frame(scene="shopkeeper", metaphor="m"):
    return {"title": "t", "metaphor": metaphor, "svg_scene": scene, "caption": "c"}


def test_story_needs_exactly_three_frames_and_known_scenes():
    ok = _lesson(story_frames=[_frame(), _frame("<script>alert(1)</script>"), _frame("doorkey")])
    assert [f.svg_scene for f in ok.story_frames] == ["shopkeeper", "idea", "doorkey"]   # unknown name becomes the default picture
    assert _lesson(story_frames=[_frame(), _frame()]).story_frames == []
    assert _lesson(story_frames=[_frame(), _frame(), _frame(metaphor="")]).story_frames == []
    assert _lesson(story_frames="nope").story_frames == [] and _lesson().story_frames == []
    assert "idea" in SCENE_KEYS


def test_ai_plan_is_cleaned_capped_and_optional():
    plan = {"steps": ["<b>one</b>", "two", "", "three", "4", "5", "6", "7"], "tradeoff": "x" * 999, "pitch_30s": "Say this."}
    p = _lesson(ai_plan=plan).ai_plan
    assert p.steps[0] == "one" and len(p.steps) == 6 and len(p.tradeoff) == 320
    assert _lesson(ai_plan={"steps": ["only one"], "pitch_30s": "x"}).ai_plan is None      # too thin: dropped, lesson still valid
    assert _lesson(ai_plan="junk").ai_plan is None and _lesson().ai_plan is None


def test_prompt_lab_carries_the_plan_when_valid():
    raw = {"sections": [{"tag": "TASK", "body": "a"}, {"tag": "ROLE", "body": "b"}, {"tag": "CONTEXT", "body": "c"}],
           "ai_plan": {"steps": ["a", "b"], "tradeoff": "t", "pitch_30s": "p"}}
    assert parse_prompt_lab(raw, "idea").ai_plan.pitch_30s == "p"
    raw["ai_plan"] = {"steps": ["a"]}
    assert parse_prompt_lab(raw, "idea").ai_plan is None


# ---- teach first: article, scenario, theory vs practice, check ---------------------------------------------------
def _tstep(**kw):
    return Step.model_validate({"title": "T", **kw})


def test_old_style_step_gets_an_article_and_a_check_built_from_its_fields():
    s = _tstep(goal="Explain X.", concept="First idea.", analogy="Like a key.", key_point="Keep it.", explain="Because.")
    assert s.mode == "teach_first" and s.situation is None
    assert s.mini_article.headline == "T" and s.mini_article.paragraphs == ["First idea.", "Like a key."]
    assert s.check.question == "Explain X." and s.check.correct_explanation == "Because."


def test_new_style_step_needs_no_goal_or_concept_and_backfills_them():
    s = _tstep(mini_article={"paragraphs": ["Para **one**.", "Para two.", "Three.", "Four dropped."], "bullets": ["a"]},
              check={"question": "Why?", "options_or_rubric": ["a", {"text": "b", "ok": True}, "", 5], "correct_explanation": "Because.",
                     "common_mistake_explanation": "Mixing it up."})
    assert len(s.mini_article.paragraphs) == 3 and s.concept == "Para **one**." and s.goal == "Why?" and s.explain == "Because."
    assert [o.text for o in s.check.options_or_rubric] == ["a", "b"]


def test_scenario_needs_a_usable_situation_or_falls_back_to_the_article():
    good = {"context": "You get a call.", "dilemma": "What now?", "options": [{"text": "a", "ok": False, "why": "no"}, {"text": "b", "ok": True, "why": "yes"}]}
    assert _tstep(goal="g", mode="scenario_star", situation=good).mode == "scenario_star"
    for bad in ({**good, "options": [{"text": "only", "ok": True}]},                      # one option
                {**good, "options": [{"text": "a", "ok": True}, {"text": "b", "ok": True}]},   # no wrong option
                {**good, "options": [{"text": "a", "ok": False}, {"text": "b", "ok": False}]}, # no right option
                {**good, "context": ""}, "junk"):
        s = _tstep(goal="g", mode="scenario_star", situation=bad)
        assert s.mode == "teach_first" and s.situation is None
    assert _tstep(goal="g", mode="<script>").mode == "teach_first"


def test_theory_vs_practice_must_be_complete_and_junk_blocks_never_fail_the_tstep():
    assert _tstep(goal="g", theory_vs_practice={"rule_name": "R", "in_theory": "T", "in_practice": "P"}).theory_vs_practice.rule_name == "R"
    assert _tstep(goal="g", theory_vs_practice={"rule_name": "R", "in_theory": "T"}).theory_vs_practice is None
    s = _tstep(goal="g", mini_article="nope", situation=7, theory_vs_practice=[], check="x")
    assert s.mini_article is None and s.situation is None and s.theory_vs_practice is None and s.check.question == "g"


def test_markup_in_new_fields_is_stripped_and_lengths_are_capped():
    s = _tstep(goal="g", mini_article={"headline": "<b>H</b>", "paragraphs": ["<script>x</script>" + "a" * 900]},
              check={"question": "q", "correct_explanation": "c" * 900})
    assert s.mini_article.headline == "H" and "<" not in s.mini_article.paragraphs[0] and len(s.mini_article.paragraphs[0]) == 640
    assert len(s.check.correct_explanation) == 480
