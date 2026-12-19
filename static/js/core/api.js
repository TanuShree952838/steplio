/* API contract: request shapes and fetch wrappers for /api/*. */
// -----------------------------------------------------------------------
// 4. API CONTRACT (audience mapped from depth + minutes passed)
// -----------------------------------------------------------------------
const DEPTH_TO_AUDIENCE = {
  beginner: 'citizen',
  task_ready: 'student',
  pro: 'engineer',
};

// timeoutMs: abort a slow call. retries: extra attempts for timeouts, network errors and 502/504 only
// (never 400/429/503: those will not get better by asking again). The server caches a finished answer,
// so a retry after a slow first call is normally free.
async function postJson(url, payload, opts = {}) {
  const { timeoutMs = 30000, retries = 0, onRetry } = opts;   // nothing waits forever
  for (let attempt = 0; ; attempt++) {
    const ctl = timeoutMs ? new AbortController() : null;
    const timer = ctl ? setTimeout(() => ctl.abort(), timeoutMs) : null;
    let failure = null;
    try {
      let res;
      try {
        res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload), signal: ctl ? ctl.signal : undefined });
      } catch (netErr) {
        const timedOut = netErr && netErr.name === 'AbortError';
        failure = new Error(timedOut ? 'timeout' : 'network');
        failure.kind = timedOut ? 'timeout' : 'network';
        failure.retryable = true;
        failure.userMessage = timedOut ? 'The AI did not answer in time.' : 'Cannot reach the server. Check your connection and try again.';
      }
      if (!failure) {
        let body = null;
        try { body = await res.json(); } catch (_parse) { /* non-JSON error page */ }
        if (res.ok) return body;
        failure = new Error(`HTTP ${res.status}`);
        failure.status = res.status;
        failure.kind = 'http';
        failure.retryable = res.status === 502 || res.status === 504;
        failure.userMessage = typeof body?.detail === 'string' ? body.detail : '';
      }
    } finally {
      if (timer) clearTimeout(timer);
    }
    if (!failure.retryable || attempt >= retries) throw failure;
    if (onRetry) onRetry(failure);
    await sleep(600);
  }
}

const API = {
  async analyze(payload) {
    if (USE_MOCK_DATA) { await sleep(420); return buildMockAnalysis(payload); }
    return postJson('/api/analyze', payload, {
      timeoutMs: 100000, retries: 1,         // a full lesson is a long reply; the server limits each attempt itself
      onRetry: () => StepcheckProgress.noteProgress('Taking longer than usual. Trying once more...'),
    });
  },
  async checkStep(payload) {
    if (USE_MOCK_DATA || state.isSample) { await sleep(240); return buildMockCheckStep(payload); }
    return postJson('/api/check-step', payload);
  },
  async teachBack(payload) {
    if (USE_MOCK_DATA || state.isSample) { await sleep(260); return buildMockTeachBack(payload); }
    return postJson('/api/teach-back', payload);
  },
  async resources(payload) {
    if (USE_MOCK_DATA || state.isSample) { await sleep(350); return buildMockResources(payload); }
    return postJson('/api/resources', payload);
  },
  async promptLab(payload) {
    if (USE_MOCK_DATA) { await sleep(220); return buildMockPromptUpgrade(payload); }
    return postJson('/api/prompt-lab', payload);
  },
};

// Everything the backend needs to judge one step (the mock ignores the extras).
function stepContext(step) {
  return {
    topic: state.analysis.topic_title,
    audience: DEPTH_TO_AUDIENCE[state.depthLevel] || 'citizen',
    depth: state.depthLevel,
    milestone_id: step.id,
    milestone_title: step.title,
    milestone_goal: checkOf(step).question || step.goal,
    reference: checkReference(step),
  };
}
