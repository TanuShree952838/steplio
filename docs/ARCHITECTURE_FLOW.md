# How Steplio works under the hood

Four modules, each as a diagram, a 30-second pitch and the edge cases. Back to the [README](../README.md).

---

## 1. Retry, cache and fallback: `core/api.js` + `core/resilience.js`

```mermaid
flowchart TD
    A["API.analyze()<br/>postJson: timeout 100 s, retries 1"] --> B{"Result?"}
    B -->|"200"| OK["Show lesson"]
    B -->|"timeout / network / 502 / 504"| C["onRetry: 'Taking longer than usual...'<br/>wait 600 ms"]
    B -->|"400 / 429 / 503"| E
    C --> D["Second attempt"]
    D -->|"200 (often a server cache hit)"| OK
    D -->|"fails again"| E["resilience.js: showAnalyzeError"]
    E --> F["Retry button"]
    E --> G["Load Sample Breakdown<br/>(data/fallbacks.js, works offline)"]
    classDef ok fill:#e6f4ea,stroke:#2e7d32
    classDef bad fill:#fff4e5,stroke:#ef6c00
    class OK ok
    class E bad
```

> **30 seconds:** Every AI call has a timeout and one retry for timeouts and 502/504 only. The server caches finished
> answers, so a retry is usually free. If it still fails, the learner gets a sample lesson instead of a dead end.

- **Where the loop lives:** `api.js` (`postJson`). `resilience.js` is the progress display and error screen.
- **Cache key:** hash of `CACHE_VERSION` (now `v6`), kind and request, so a prompt change cannot serve old shapes.
- **Server side:** each Gemini attempt has its own 45 s limit and up to 2 retries; every billed attempt counts toward the daily cap.
- **Trade-off:** one retry bounds the wait, but gives up on a slow-but-working model. Streaming would fix that at higher complexity.

---

## 2. Streaks and guest storage: `features/history.js`

```mermaid
flowchart LR
    S["Lesson finished<br/>every step passed"] --> T["save(): stamp completedAt"]
    T --> L[("localStorage<br/>stepcheck_history_v1")]
    L --> D["activeDays():<br/>local YYYY-MM-DD set"]
    D --> N["dayNum(): whole days<br/>since 1970 via Date.UTC"]
    N --> LS["Longest: sort, +1 chain"]
    N --> CS["Current: start today<br/>or yesterday, walk back"]
    L <--> X["Export / import JSON<br/>(re-validated field by field)"]
```

> **30 seconds:** Store the day each lesson finished, turn days into integers, then count consecutive integers backwards
> from today, or from yesterday if you have not studied yet today.

- **Edge cases:** two lessons on one day count once; yesterday keeps the streak alive; `Date.UTC` avoids daylight-saving off-by-one.
- **Untrusted imports:** `cleanStep` and `cleanResume` rebuild every field, so a hand-edited file cannot inject markup.
- **Storage:** `localStorage` only (no accounts, no IndexedDB). The key keeps its old `stepcheck_` name so saved history survives the rename.
- **Trade-off:** clearing the browser loses history; export is the backup. Cloud sync is a later stage.

---

## 3. Tool registry and sanitising: `tools/`

```mermaid
flowchart TD
    R["POST /api/tools/{tool}/execute"] --> T{"Tool known?"}
    T -->|"no"| E404["404"]
    T -->|"yes"| A{"Action allowed?"}
    A -->|"no"| E400["400"]
    A -->|"yes"| V["schema.validate()<br/>types, enum, limits,<br/>additionalProperties: false"]
    V -->|"bad"| E400
    V -->|"ok"| AD["Adapter runs"]
    AD --> ICS["ics.py: strip control + bidi chars,<br/>escape + fold (RFC 5545),<br/>percent-encode URL parts"]
    ICS --> OUT["Calendar link / .ics file"]
    AD -->|"exception"| E500["500: fixed message,<br/>details only in logs"]
    BOOT["Startup: MCP_*_ENABLED=1<br/>without a live adapter"] --> STOP["Refuses to start"]
```

> **30 seconds:** Tools look like MCP tools (name, actions, schema). Input is validated before any adapter sees it, text is
> sanitised, errors never leak details, and a flag can never pretend a tool is connected.

- **Files:** `base.py`, `registry.py`, `schema.py`, `calendar_tool.py`, `gmeet_tool.py`, `ics.py`.
- **Calendar:** a Google Calendar link plus an `.ics` with a 10-minute reminder. **Meet:** an honest demo stub, no link is created.
- **Browser side:** only `https` links on `calendar.google.com` are opened.
- **Trade-off:** a hand-written validator covers only the keywords used, with no dependency and a small attack surface.

---

## 4. CSP event delegation: `core/actions.js` + `actions-registry.js`

```mermaid
flowchart LR
    M["Markup<br/>data-action='name'<br/>data-args='[...]'"] --> E["Click / input / change / keydown"]
    E --> L["ONE listener per event<br/>on document"]
    L --> F["Find nearest element<br/>with the attribute"]
    F --> RG{"Name in<br/>actions-registry.js?"}
    RG -->|"yes"| CALL["fn(...args, {el, event})"]
    RG -->|"no"| NOP["Nothing runs"]
    CSP["CSP: script-src has no<br/>'unsafe-inline'"] -.->|"blocks inline onclick and script"| M
```

> **30 seconds:** Buttons carry a name, never code. One listener looks the name up in an allow-list, so the CSP can forbid
> inline scripts and even markup built from AI output cannot call an arbitrary function.

- **Attributes:** `data-action` (click), `data-on-input`, `data-on-change`, `data-on-keydown`.
- **Edge cases:** bad `data-args` JSON means no args; a test checks every action name in the markup is registered.
- **Honest note:** `style-src` still allows `'unsafe-inline'` because the Tailwind CDN injects styles.
- **Trade-off:** one registry line per new control, in return for one place to audit.

---

## 5. Lesson stage (teach-first)

```mermaid
flowchart TD
    S["Step from /api/analyze<br/>(or fallbacks.js)"] --> M{"mode"}
    M -->|"teach_first"| A["mini_article + visual"] --> T["I've read this: test me<br/>or Skip check"]
    M -->|"scenario_star"| B["situation + options"] --> C["choose option<br/>(wrong: why + hint tier)"]
    T --> V["check: AI judge gets the model answer,<br/>feedback names the idea"]
    C --> R
    V --> R["Reveal: rule_name,<br/>in_theory, in_practice"]
    R --> N["Continue / Summary"]
```

> **30 seconds:** Each step carries its own article or situation, check, and theory-vs-practice, written once with the lesson.
> Hints cost no extra AI call, and an older saved lesson without these fields still renders by deriving them.

- **Story and diagram** (`story.js`): the model names a scene from 15 allowed keys; the browser draws the SVG.
- **How AI approached this** (`ai-plan.js`): a design summary, **not** a record of the model's reasoning.
- **Voice and tone** (`tts.js`): grouped browser voices and three tone presets, saved in `localStorage`.
