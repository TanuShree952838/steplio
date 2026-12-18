import asyncio
import logging

import pytest
from google.genai import errors as genai_errors

from conftest import make_client
from services.gemini_client import TTLCache, UpstreamError, parse_json_object


def run(coro):
    return asyncio.run(coro)


def gen(client, **kw):
    kw.setdefault("system", "s")
    kw.setdefault("user", "u")
    kw.setdefault("parse", lambda d: d)
    return run(client.generate(**kw))


def test_parses_fenced_json_and_chatter():
    assert parse_json_object('```json\n{"a": 1}\n```') == {"a": 1}
    assert parse_json_object('Sure! {"a": 2} hope that helps') == {"a": 2}
    with pytest.raises(ValueError):
        parse_json_object("no json here")


def test_retries_transient_errors_then_succeeds():
    _, sdk, client = make_client([genai_errors.ServerError(503, {"error": {"message": "busy"}}),
                                  genai_errors.ClientError(429, {"error": {"message": "slow"}}),
                                  {"ok": True}], gemini_max_retries=2)
    assert gen(client) == {"ok": True}
    assert len(sdk.calls) == 3


def test_does_not_retry_client_errors():
    _, sdk, client = make_client([genai_errors.ClientError(400, {"error": {"message": "bad"}})])
    with pytest.raises(UpstreamError) as e:
        gen(client)
    assert e.value.kind == "unavailable" and len(sdk.calls) == 1


def test_gives_up_after_max_retries_with_rate_limit_kind():
    _, sdk, client = make_client([genai_errors.ClientError(429, {"error": {"message": "x"}})],
                                 gemini_max_retries=1)
    with pytest.raises(UpstreamError) as e:
        gen(client)
    assert e.value.kind == "rate_limited" and len(sdk.calls) == 2


def test_bad_output_is_retried_then_reported():
    _, sdk, client = make_client(["not json", "still not", {"fixed": 1}], gemini_max_retries=2)
    assert gen(client) == {"fixed": 1}
    _, sdk2, client2 = make_client(["nope"], gemini_max_retries=1)
    with pytest.raises(UpstreamError) as e:
        gen(client2)
    assert e.value.kind == "bad_output" and len(sdk2.calls) == 2


def test_parse_failure_counts_as_bad_output():
    def parse(d):
        raise ValueError("schema mismatch")
    _, _, client = make_client([{"a": 1}], gemini_max_retries=0)
    with pytest.raises(UpstreamError) as e:
        gen(client, parse=parse)
    assert e.value.kind == "bad_output"


def test_timeout_maps_to_timeout_kind():
    _, sdk, client = make_client([asyncio.TimeoutError()], gemini_max_retries=1)
    with pytest.raises(UpstreamError) as e:
        gen(client)
    assert e.value.kind == "timeout" and len(sdk.calls) == 2


def test_cache_returns_same_result_without_second_call():
    _, sdk, client = make_client([{"n": 1}, {"n": 2}])
    assert gen(client, cache_key="k") == {"n": 1}
    assert gen(client, cache_key="k") == {"n": 1}
    assert len(sdk.calls) == 1
    assert gen(client, cache_key="other") == {"n": 2}


def test_ttl_cache_expires_and_evicts_lru():
    now = [0.0]
    c = TTLCache(ttl=10, max_entries=2, clock=lambda: now[0])
    c.set("a", 1); c.set("b", 2); c.get("a"); c.set("c", 3)
    assert c.get("b") is None and c.get("a") == 1 and c.get("c") == 3
    now[0] = 11
    assert c.get("a") is None and len(c) == 1


def test_secrets_and_payloads_are_never_logged(caplog):
    caplog.set_level(logging.DEBUG)
    _, _, client = make_client([{"ok": 1}], gemini_api_key="SECRET-KEY-123")
    gen(client, user="PRIVATE LEARNER TEXT", image=(b"IMAGEBYTES", "image/png"))
    log_text = caplog.text
    assert "SECRET-KEY-123" not in log_text and "PRIVATE LEARNER TEXT" not in log_text
    assert "IMAGEBYTES" not in log_text
