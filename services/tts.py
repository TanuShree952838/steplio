"""Optional server-side text-to-speech. Off by default.

The browser's own voices are used unless TTS_PROVIDER names a provider registered below.
To add one (for example Google Cloud Text-to-Speech or ElevenLabs): write a class with an async
``synthesize(text, lang, speed[, pitch]) -> (audio_bytes, content_type)`` method (add a ``pitch`` parameter
if the service can set it; the browser sends the learner's tone preset as speed and pitch, and a language such as
en-IN or hi-IN), register a factory in
``PROVIDERS``, and set TTS_PROVIDER. Keep credentials in the environment or the service account,
never in the repo. Cloud voices are billed per character, so the endpoint is rate limited and capped.
"""
from __future__ import annotations

from typing import Callable, Protocol


class TTSProvider(Protocol):
    async def synthesize(self, text: str, lang: str, speed: float) -> tuple[bytes, str]: ...


# name -> factory(). Empty on purpose: nothing is enabled until a provider is written and registered.
PROVIDERS: dict[str, Callable[[], TTSProvider]] = {}


def build_provider(name: str) -> TTSProvider | None:
    name = (name or "").strip().lower()
    if name in ("", "none", "off"):
        return None
    factory = PROVIDERS.get(name)
    if factory is None:
        raise ValueError(f"Unsupported TTS_PROVIDER {name!r}. Registered: {sorted(PROVIDERS) or 'none'}")
    return factory()
