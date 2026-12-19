# How Steplio works under the hood

Five modules and their edge cases. Back to the [README](../README.md).

---

## 1. Retry, cache and fallback: `core/api.js` + `core/resilience.js`

- **Where the loop lives:** `api.js` (`postJson`). `resilience.js` is the progress display and error screen.
- **Cache key:** hash of `CACHE_VERSION` (now `v6`), kind and request, so a prompt change cannot serve old shapes.
- **Server side:** each Gemini attempt has its own 45 s limit and up to 2 retries; every billed attempt counts toward the daily cap.
- **Trade-off:** one retry bounds the wait, but gives up on a slow-but-working model. Streaming would fix that at higher complexity.

---

## 2. Streaks and guest storage: `features/history.js`

- **Edge cases:** two lessons on one day count once; yesterday keeps the streak alive; `Date.UTC` avoids daylight-saving off-by-one.
- **Untrusted imports:** `cleanStep` and `cleanResume` rebuild every field, so a hand-edited file cannot inject markup.
- **Storage:** `localStorage` only (no accounts, no IndexedDB). The key keeps its old `stepcheck_` name so saved history survives the rename.
- **Trade-off:** clearing the browser loses history; export is the backup. Cloud sync is a later stage.

---

## 3. Tool registry and sanitising: `tools/`

- **Files:** `base.py`, `registry.py`, `schema.py`, `calendar_tool.py`, `gmeet_tool.py`, `ics.py`.
- **Calendar:** a Google Calendar link plus an `.ics` with a 10-minute reminder. **Meet:** an honest demo stub, no link is created.
- **Browser side:** only `https` links on `calendar.google.com` are opened.
- **Trade-off:** a hand-written validator covers only the keywords used, with no dependency and a small attack surface.

---

## 4. CSP event delegation: `core/actions.js` + `actions-registry.js`

- **Attributes:** `data-action` (click), `data-on-input`, `data-on-change`, `data-on-keydown`.
- **Edge cases:** bad `data-args` JSON means no args; a test checks every action name in the markup is registered.
- **Honest note:** `style-src` still allows `'unsafe-inline'` because the Tailwind CDN injects styles.
- **Trade-off:** one registry line per new control, in return for one place to audit.

---

## 5. Lesson stage (teach-first)

- **Story and diagram** (`story.js`): the model names a scene from 15 allowed keys; the browser draws the SVG.
- **How AI approached this** (`ai-plan.js`): a design summary, **not** a record of the model's reasoning.
- **Voice and tone** (`tts.js`): grouped browser voices and three tone presets, saved in `localStorage`.
