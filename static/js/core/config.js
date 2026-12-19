/* Runtime flags. ?mock=1 turns on the offline demo (no server calls). */
// Live mode calls the FastAPI backend. Add ?mock=1 to the URL for an offline demo with built-in scenarios.
const USE_MOCK_DATA = new URLSearchParams(location.search).get('mock') === '1';
