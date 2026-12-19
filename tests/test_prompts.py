

def test_analyze_user_message_states_the_exact_step_count():
    from schemas import AnalyzeRequest, step_count
    from services.prompts import build_analyze
    for minutes, n in ((5, 3), (15, 4), (30, 5)):
        assert step_count(minutes) == n
        _, user = build_analyze(AnalyzeRequest(text="Spot a scam", minutes=minutes), has_image=False)
        assert f"Write exactly {n} steps" in user
