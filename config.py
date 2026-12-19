"""Centralized, environment-driven settings for stepcheck.dev.

Everything tunable lives here and is read from environment variables. Nothing
is read at import time, so tests can import the app without credentials; the
API key is validated when the application starts (fail fast, never default to
an empty key).
"""
from __future__ import annotations

import os
from dataclasses import dataclass
from functools import lru_cache


def _int(name: str, default: int, *, lo: int = 0, hi: int = 10**9) -> int:
    raw = os.environ.get(name, "").strip()
    if not raw:
        return default
    try:
        value = int(raw)
    except ValueError:
        raise RuntimeError(f"{name} must be an integer") from None
    if not lo <= value <= hi:
        raise RuntimeError(f"{name} must be between {lo} and {hi}")
    return value


def _float(name: str, default: float, *, lo: float = 0.0, hi: float = 1e9) -> float:
    raw = os.environ.get(name, "").strip()
    if not raw:
        return default
    try:
        value = float(raw)
    except ValueError:
        raise RuntimeError(f"{name} must be a number") from None
    if not lo <= value <= hi:
        raise RuntimeError(f"{name} must be between {lo} and {hi}")
    return value


@dataclass(frozen=True)
class Settings:
    # --- secrets -----------------------------------------------------------
    gemini_api_key: str = ""

    # --- model & upstream behaviour ---------------------------------------
    gemini_model: str = "gemini-2.5-flash"
    gemini_timeout_s: float = 25.0       # per attempt
    gemini_max_retries: int = 2          # retries after the first attempt
    gemini_backoff_base_s: float = 0.6   # 0.6s, 1.2s, ... plus jitter
    gemini_backoff_max_s: float = 4.0
    gemini_temperature: float = 0.4
    gemini_max_output_tokens: int = 4096
    gemini_max_concurrency: int = 8      # in-flight Gemini calls per instance

    # --- resources ("Go Deeper"): Google Search grounding is billed per grounded call ---
    resources_daily_limit: int = 200      # grounded calls per instance per UTC day
    resources_rate_max: int = 5           # per client IP ...
    resources_rate_window_s: int = 600    # ... per window
    resources_cache_ttl_s: int = 21_600   # 6 h: the same topic costs nothing twice
    resources_max_retries: int = 1        # retries of a billed call are kept low

    # --- optional server TTS (off unless a provider is registered and named) ---
    tts_provider: str = ""
    tts_daily_limit: int = 500            # synthesized clips per instance per UTC day
    tts_max_chars: int = 400

    # --- input limits ------------------------------------------------------
    max_text_chars: int = 4_000
    max_attempt_chars: int = 1_000
    max_image_bytes: int = 8 * 1024 * 1024
    max_body_bytes: int = 16 * 1024 * 1024

    # --- abuse protection --------------------------------------------------
    rate_limit_max: int = 30             # requests ...
    rate_limit_window_s: int = 60        # ... per window, per client IP
    trusted_proxy_hops: int = 1          # proxies in front of us (Cloud Run = 1)

    # --- cache (in-memory, per instance, idempotency + latency) ------------
    cache_ttl_s: int = 600
    cache_max_entries: int = 128

    # --- runtime -----------------------------------------------------------
    port: int = 8080
    log_level: str = "INFO"

    @classmethod
    def from_env(cls) -> "Settings":
        key = os.environ.get("GEMINI_API_KEY", "").strip()
        if not key:
            raise RuntimeError(
                "GEMINI_API_KEY environment variable is required. "
                "Export it (see .env.example) before starting the server."
            )
        d = cls()
        return cls(
            gemini_api_key=key,
            gemini_model=os.environ.get("GEMINI_MODEL", d.gemini_model).strip() or d.gemini_model,
            gemini_timeout_s=_float("GEMINI_TIMEOUT_S", d.gemini_timeout_s, lo=1, hi=120),
            gemini_max_retries=_int("GEMINI_MAX_RETRIES", d.gemini_max_retries, hi=5),
            gemini_backoff_base_s=_float("GEMINI_BACKOFF_BASE_S", d.gemini_backoff_base_s, hi=30),
            gemini_backoff_max_s=_float("GEMINI_BACKOFF_MAX_S", d.gemini_backoff_max_s, hi=60),
            gemini_temperature=_float("GEMINI_TEMPERATURE", d.gemini_temperature, hi=2),
            gemini_max_output_tokens=_int("GEMINI_MAX_OUTPUT_TOKENS", d.gemini_max_output_tokens, lo=256, hi=32768),
            gemini_max_concurrency=_int("GEMINI_MAX_CONCURRENCY", d.gemini_max_concurrency, lo=1, hi=100),
            resources_daily_limit=_int("RESOURCES_DAILY_LIMIT", d.resources_daily_limit, hi=100_000),
            resources_rate_max=_int("RESOURCES_RATE_MAX", d.resources_rate_max, lo=1, hi=1000),
            resources_rate_window_s=_int("RESOURCES_RATE_WINDOW_S", d.resources_rate_window_s, lo=1, hi=86_400),
            resources_cache_ttl_s=_int("RESOURCES_CACHE_TTL_S", d.resources_cache_ttl_s, hi=604_800),
            resources_max_retries=_int("RESOURCES_MAX_RETRIES", d.resources_max_retries, hi=3),
            tts_provider=os.environ.get("TTS_PROVIDER", d.tts_provider).strip().lower(),
            tts_daily_limit=_int("TTS_DAILY_LIMIT", d.tts_daily_limit, hi=100_000),
            tts_max_chars=_int("TTS_MAX_CHARS", d.tts_max_chars, lo=20, hi=2000),
            max_text_chars=_int("MAX_TEXT_CHARS", d.max_text_chars, lo=100, hi=20_000),
            max_attempt_chars=_int("MAX_ATTEMPT_CHARS", d.max_attempt_chars, lo=100, hi=5_000),
            max_image_bytes=_int("MAX_IMAGE_BYTES", d.max_image_bytes, lo=1024, hi=20 * 1024 * 1024),
            max_body_bytes=_int("MAX_BODY_BYTES", d.max_body_bytes, lo=1024, hi=32 * 1024 * 1024),
            rate_limit_max=_int("RATE_LIMIT_MAX", d.rate_limit_max, lo=1, hi=10_000),
            rate_limit_window_s=_int("RATE_LIMIT_WINDOW_S", d.rate_limit_window_s, lo=1, hi=3600),
            trusted_proxy_hops=_int("TRUSTED_PROXY_HOPS", d.trusted_proxy_hops, hi=5),
            cache_ttl_s=_int("CACHE_TTL_S", d.cache_ttl_s, hi=86_400),
            cache_max_entries=_int("CACHE_MAX_ENTRIES", d.cache_max_entries, hi=10_000),
            port=_int("PORT", d.port, lo=1, hi=65535),
            log_level=os.environ.get("LOG_LEVEL", d.log_level).strip().upper() or d.log_level,
        )


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings.from_env()
