# Third-party notices

Steplio's own code is under the [Apache License 2.0](LICENSE) (see [NOTICE](NOTICE)). It uses the open-source components and services below, each under its
own licence. Nothing here is bundled in the repository except where noted; the page loads the front-end items from public CDNs.

## Front end (loaded in the browser)

| Component | Licence | Used for |
|---|---|---|
| Tailwind CSS (Play CDN) | MIT | Styling |
| Mermaid | MIT | Diagram mode |
| Plus Jakarta Sans, JetBrains Mono (Google Fonts) | SIL Open Font License 1.1 | Typography |
| Material Symbols Outlined (Google Fonts) | Apache 2.0 | Icons |
| Emoji | Drawn by the visitor's own device font | Story-mode illustrations |

## Back end (see `requirements.txt` for exact versions)

FastAPI (MIT), Starlette and Uvicorn (BSD-3-Clause), Pydantic (MIT), HTTPX (BSD-3-Clause), `google-genai` and
`google-cloud-firestore` (Apache 2.0). Each transitive dependency keeps its own licence; audit with `pip-licenses` or `pip-audit`.

## Media tooling (`media/`, not used by the app)

`websockets` (BSD-3-Clause) drives headless Chrome to capture the screenshots and video. The demo voiceover is the macOS
"Tara" system voice, generated locally.

## Services and AI

- **Gemini** (Google) generates lessons and judges answers, called through Vertex AI. Output is AI-generated; the app labels
  it and treats model input and output as untrusted. Use of the model is subject to Google's Gemini and Google Cloud terms.
- **Google Calendar** links and `.ics` files are produced locally; no Google sign-in is used and no data is sent to Google
  until the user opens the link themselves.
- Gemini, Google, Google Cloud, Google Calendar and Meet are trademarks of Google LLC. Steplio is an independent hackathon
  project and is not affiliated with or endorsed by Google.

## Original content

The lesson text, sample lessons, prompts, illustrations (emoji-and-shape compositions), screenshots, cover and demo video were
made for this project. Facts in the India-focused lessons (for example the 1930 cyber-crime helpline, UPI and the DPDP Act 2023)
are general public knowledge, summarised in the author's own words. Learners should check official sources for legal advice.
