"""Browser regression for the lesson stage. Skipped when Chrome/Chromium is not installed."""
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent / "e2e"))
import run as e2e  # noqa: E402

pytestmark = pytest.mark.skipif(e2e.find_chrome() is None, reason="Chrome/Chromium not installed")


@pytest.fixture(scope="module")
def lesson():
    return e2e.run_script(Path(__file__).resolve().parent / "e2e" / "lesson_flow.js")


def test_page_ran_clean(lesson):
    assert "error" not in lesson, lesson.get("error")
    assert lesson["unhandled"] == [] and lesson["csp"] == []
    assert lesson["inlineHandlers"] == 0 and lesson["inlineScripts"] == 0


def test_reading_area_is_at_least_75_percent_and_the_rail_at_most_25(lesson):
    assert lesson["mainPct"] >= 75, lesson["mainPct"]
    assert lesson["railPct"] <= 25, lesson["railPct"]
    assert lesson["lockedPct"] <= 20, lesson["lockedPct"]            # locked steps never take more than a fifth of the screen
    assert lesson["railRows"] == lesson["steps"] + 1                 # the steps plus the summary


def test_teach_and_show_come_before_try(lesson):
    t = lesson["teachFirst"]
    assert t["concept"] and t["analogy"] and t["flow"] and t["tryHidden"] and t["cta"]
    assert lesson["tryAfterCta"] is True


def test_three_hints_reveal_in_order_without_a_red_banner(lesson):
    assert lesson["afterWrong1"] == [1]
    assert lesson["afterWrong2"] == [1, 2]
    assert lesson["afterHintClick"] == [1, 2, 3]
    assert lesson["hintBtnGone"] and lesson["revealVisibleAfter2"] and lesson["noRedBanner"]


def test_continue_advances_the_step_and_the_rail(lesson):
    assert lesson["continueText"].startswith("Continue to Step 2: ")
    a = lesson["advance"]
    assert a["before"] != a["after"] and a["viewIdx"] == 1 and a["activeRail"] == "1" and a["hash"] == "#step-2" and a["tryHidden"]
    assert lesson["railCheckShown"]


def test_show_answer_unblocks_a_stuck_step_and_marks_it_for_review(lesson):
    r = lesson["reveal"]
    assert r["success"] and r["explained"] and r["revealed"][1] is True


def test_last_step_leads_to_the_summary_with_mastery_streak_and_scheduling(lesson):
    assert lesson[f"step{lesson['steps']}Btn"].startswith("Complete Lesson & View Summary")
    assert lesson["takeawayHiddenBeforeSummary"] is True
    s = lesson["summary"]
    assert s["hash"] == "#summary" and "Lesson complete" in s["heading"] and s["badge"] and s["streak"]
    assert s["takeaway"] and s["teachback"] and s["schedule"] and s["persisted"]


def test_include_paid_stays_off_by_default(lesson):
    assert lesson["libraryPaidDefaultOff"] is True


CHROME_JS = Path(__file__).resolve().parent / "e2e" / "chrome_nav.js"


@pytest.fixture(scope="module", params=["1280,900", "500,900"], ids=["desktop", "mobile"])
def chrome(request):
    return request.param, e2e.run_script(CHROME_JS, window=request.param)


def test_header_and_footer_everywhere(chrome):
    size, r = chrome
    assert "error" not in r, r.get("error")
    assert r["unhandled"] == [] and r["csp"] == [] and r["inlineHandlers"] == 0
    assert r["credit"] and r["brand"] and r["copyright"] and r["privacyBadge"] and r["seasonSlot"] and r["cloudSyncSoon"]
    assert r["footerCols"] == ["Product", "Resources", "Trust & Info"] and r["footerLinks"] >= 12
    assert r["streakVisible"] and r["scrolled"]["cls"] and r["scrolled"]["before"] != r["scrolled"]["after"]


def test_every_route_renders_with_its_link_active_and_no_sideways_scroll(chrome):
    _, r = chrome
    assert set(r["routes"]) == {"/", "/library", "/prompt-lab", "/about", "/history"}
    assert all(v["view"] and v["active"] and v["title"] and v["noHScroll"] for v in r["routes"].values())
    assert all(v["path"] and v["target"] for v in r["anchors"].values()) and len(r["anchors"]) == 7


def test_desktop_nav_vs_mobile_drawer(chrome):
    size, r = chrome
    if size.startswith("1280"):
        assert r["desktopNav"] == ["Learn & Check", "Explore Library", "Prompt Lab", "About"] and r["ctaVisible"] and not r["menuBtnVisible"]
    else:
        assert r["menuBtnVisible"] and r["desktopNav"] == []
        d = r["drawer"]
        assert d["open"] and d["expanded"] == "true" and d["cta"] and d["closedAfterNav"] and d["path"] == "/library"
        assert d["links"][:4] == ["Learn & Check", "Explore Library", "Prompt Lab", "About"]
    assert r["startLearning"] == {"path": "/", "focused": "topic-input"}


FEATURES_JS = Path(__file__).resolve().parent / "e2e" / "features.js"


@pytest.fixture(scope="module")
def features():
    r = e2e.run_script(FEATURES_JS)
    assert "error" not in r, r.get("error")
    assert r["unhandled"] == [] and r["csp"] == [] and r["inlineHandlers"] == 0
    return r


def test_voice_and_tone_selector_switches_and_persists(features):
    v, t = features["voice"], features["tones"]
    assert features["bar"]["visible"]
    assert v["groups"] == ["Smart defaults", "Indian English", "Hindi / Hinglish-friendly", "Global English"]
    assert v["heeraUnderIndian"] and v["hindiListed"] and "Heera" in v["defaultPick"]
    assert (v["hi"]["group"], v["in"]["group"], v["global"]["group"]) == ("hi", "in", "global") and v["saved"] == "auto:in"
    assert v["noIndian"]["note"] == "Best available browser voice selected" and v["noteShown"] == v["noIndian"]["note"]
    assert t["buttons"] == ["Calm Mentor", "Friendly Peer", "Quick Recap"]
    assert (t["calm"]["rate"], t["calm"]["pitch"]) == (0.9, 0.98) and (t["friendly"]["rate"], t["friendly"]["pitch"]) == (1, 1.05)
    assert (t["quick"]["rate"], t["quick"]["pitch"]) == (1.18, 1) and all(t[k]["pressed"] == "true" and t[k]["saved"] == k for k in ("calm", "friendly", "quick"))


def test_how_ai_approached_this_opens_with_plan_tradeoff_and_pitch(features):
    p = features["plan"]
    assert p["visible"] and p["closedAtStart"] and p["closedAgain"]
    assert p["open"]["expanded"] == "true" and p["open"]["body"] and p["open"]["steps"] == p["open"]["matches"] >= 2
    assert p["open"]["tradeoff"] and p["open"]["pitch"]
    assert p["prompt"]["visible"] and p["prompt"]["steps"] >= 2 and p["prompt"]["pitch"]


def test_story_and_diagram_modes_toggle_and_are_remembered(features):
    s = features["story"]
    assert s["first"] == "story" and s["frames"] == 3 and s["svgs"] == 3 and s["toggle"] == ["story:true", "diagram:false"]
    assert s["afterDiagram"]["mode"] == "diagram" and s["afterDiagram"]["frames"] == 0 and s["afterDiagram"]["flow"] and s["afterDiagram"]["saved"] == "diagram"
    assert s["afterStory"]["mode"] == "story" and s["afterStory"]["frames"] == 3
    assert s["flowchartLink"] == "mermaid" and s["noMarkupFromModel"]


TEACH_JS = Path(__file__).resolve().parent / "e2e" / "teach_first.js"


@pytest.fixture(scope="module")
def teach():
    r = e2e.run_script(TEACH_JS)
    assert "error" not in r, r.get("error")
    assert r["unhandled"] == [] and r["csp"] == [] and r["inlineHandlers"] == 0
    return r


def test_no_step_opens_with_a_bare_quiz_question(teach):
    assert set(teach["audit"]) == {"api", "scam", "english", "baby", "fde", "generic"}
    for name, rows in teach["audit"].items():
        assert rows, name
        for r in rows:
            where = f"{name} step {r['i'] + 1}"
            assert r["firstIsTeachOrSituation"] and not r["quizBeforeTeach"] and r["tryHiddenAtStart"], where
            assert r["hasArticle"] and r["badge"] and r["scenarioOk"] and r["ctaTest"] and not r["rawMarkup"], where
            if r["mode"] == "teach_first":
                assert r["skip"], where
    # the built-in samples carry the full teaching set and a real-length article
    for name in ("scam", "english", "baby", "fde", "generic"):
        for r in teach["audit"][name]:
            assert r["hasTheory"] and r["hasCheck"], (name, r["i"])
            assert 40 <= r["articleWords"] <= 170, (name, r["i"], r["articleWords"])
        assert {r["mode"] for r in teach["audit"][name]} == {"teach_first", "scenario_star"}
    live = teach["live1"]
    assert live["article"] and live["headline"] and live["tryHidden"] and live["skipBtn"]
    assert live["testBtn"].startswith("I've read this") and "Teach" in live["badge"]
    assert teach["old"] == {"article": True, "mode": "teach_first", "tryHidden": True, "test": True}


def test_wrong_answers_explain_why_in_specific_words(teach):
    w = teach["wrongTyped"]
    assert w["shown"] and w["amber"] and w["red"] == 0 and w["generic"] is False
    assert "does not yet cover" in w["feedback"] and "right way to think" in w["feedback"]   # offline judge names the missing idea
    assert "Not yet: you left out the key idea of the reference" in teach["apiWrong"]["feedback"]   # the model answer reached the real judge
    assert teach["apiWrong"]["mistake"]
    assert "Common mistake" in w["mistake"] and "right way to think" in w["mistake"]
    assert teach["live1"]["checkQuestion"].startswith("Explain why hearing a familiar voice")
    assert "does not yet cover" in teach["mock"]["fail"] and "PIN" in teach["mock"]["fail"]
    assert teach["mock"]["passed"] and "PIN means money goes out" in teach["mock"]["pass"] and "key idea" in teach["mock"]["pass"]
    s = teach["scn"]
    assert s["mode"] == "scenario_star" and s["situation"] and s["options"] == 3 and s["tryHidden"]
    assert s["wrong"]["feedback"] == s["wrong"]["expected"] and len(s["wrong"]["feedback"]) > 60
    assert s["wrong"]["mistake"] and s["wrong"]["disabled"] and s["wrong"]["tier1"] and s["wrong"]["notComplete"]


def test_skip_check_reveals_rule_and_theory_vs_practice(teach):
    k = teach["skipTeach"]
    assert k["success"] and k["explanation"] and k["theory"] and k["review"] and k["cont"]
    assert k["rule"] == "PIN means money goes out" and len(k["cards"]) == 2
    assert k["cards"][0].startswith("📘") and k["cards"][1].startswith("🛠")
    r = teach["scn"]["right"]
    assert r["done"] and r["success"] and r["theory"] and r["cards"] == 2 and r["whyText"] and r["readAfter"]
    assert r["rule"] == "Verify out of band"
    a = teach["scn"]["skip"]["after"]
    assert teach["scn"]["skip"]["btn"] and a["rule"] and a["cards"] == 2 and a["explanation"]
