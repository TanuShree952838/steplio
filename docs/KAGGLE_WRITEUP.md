# Steplio: bite-sized visual learning with spoiler-free checks

**Subtitle:** Free-first, guest-only, zero sign-up. Every step teaches before it asks, powered by Gemini on Vertex AI.

**Live demo:** https://steplio-945919980205.asia-south1.run.app (add `?mock=1` for the offline demo)
**Code:** https://github.com/TanuShree952838/steplio (check it is public before submitting)

## The problem
Help is paywalled when learners are stuck. AI tutors dump the answer. Long text does not show how a process works.
Steplio targets everyday citizens (digital safety, money), students and working professionals.

## What it does
Type any topic. Gemini builds a short lesson of 3 to 5 steps. Each step teaches **first**, in one of two modes:

- **Concept-first:** a short article, then a story or SVG diagram, then a "test me" check.
- **Scenario (STAR):** a real situation, a choice of actions, then what happened and why.

Every step ends with the rule, shown as **theory vs practice**. Wrong answers get a specific explanation: what is wrong,
the common mistake and the right way to think, plus three hint tiers. Learners can skip any check and read the
explanation instead. A summary, a day streak and a Google Calendar link or `.ics` file close each lesson.

## How Gemini is used
- **Structured output:** one JSON prompt per lesson (steps, story frames, plan), validated by Pydantic. Invalid optional
  blocks are dropped instead of failing the lesson.
- **Judging:** an AI judge compares each typed answer to the lesson's model answer and common mistake, so feedback names
  the exact idea. Hints and checks run with thinking off to save cost.
- **Prompt Lab:** turns a rough idea into a structured prompt. **Go Deeper:** links grounded with Google Search, with
  only hosts Google returned kept.
- **Model:** `gemini-3.1-flash-lite` on Vertex AI (`global`), through the Cloud Run service account, so there is no API key.

## Safety, privacy and cost
- Anonymous: no accounts. History and streaks stay in the browser and can be exported as JSON.
- Strict CSP with no inline scripts (events go through an allow-listed `data-action` registry). Learner text is fenced as
  data in prompts. Errors never leak upstream details. Calendar text is stripped and escaped.
- "Include paid" is off by default and never switches on by itself.
- Budget: scale to zero, a daily cap on billed Gemini calls, a Firestore-backed counter and a $5 budget alert.

## Built with
Python, FastAPI, vanilla JS (no build step), Gemini, Vertex AI, Cloud Run, Firestore, Cloud Build, Artifact Registry.
269 automated tests (backend plus headless-Chrome flows).

## Honest limits
- Small model: articles are often shorter than the 100 to 150 word target. `gemini-3.5-flash` would likely fix this at higher cost.
- Indian English and Hindi voices use the learner's browser voices, so quality depends on the device.
- Calendar and Meet are a link, an `.ics` file and a demo stub; there is no live Meet integration.
- Not yet load-tested; mobile layout under 500 px is unverified.

*Developed by Tanushree Sharma.*
