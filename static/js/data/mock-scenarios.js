/* Offline demo: scenario generator used when ?mock=1 or the server is unreachable. */
// -----------------------------------------------------------------------
// 5. MOCK SCENARIO GENERATOR (5m=3 steps, 15m=4 steps, 30m=5 steps)
// -----------------------------------------------------------------------
function targetStepCount(minutes) {
  if (minutes <= 5) return 3;
  if (minutes >= 30) return 5;
  return 4;
}

function buildMockAnalysis(payload) {
  const lower = (payload.text || '').toLowerCase();
  const count = targetStepCount(payload.minutes || 15);
  let base;

  if (lower.includes('upi') || lower.includes('scam') || lower.includes('voice clone') || lower.includes('kyc') || lower.includes('arrest')) {
    base = {
      topic_title: 'Spot an AI Voice / UPI Payment Scam',
      clarity_check: null,
      steps: [
        {
          tag: 'trick', icon: 'scammer',
          title: 'The Hook: Panicked Call or "Receive Money" QR',
          summary: 'Scammer clones 3s of voice or sends a UPI Collect / QR code claiming you will receive ₹5,000.',
          goal: 'Explain why hearing a familiar voice or seeing a QR code never guarantees an incoming credit.',
          hint: 'Does receiving money on UPI ever ask you to enter your PIN or scan someone else’s QR?',
          keywords: ['pin', 'never', 'receive', 'clone', 'voice', 'send', 'qr', 'fake'],
          drill: { q: 'A buyer says "Enter your UPI PIN to receive ₹2,000 advance." What happens if you do?', opts: [{ l: 'Money leaves YOUR bank account', ok: true }, { l: 'Money arrives faster', ok: false }], exp: 'UPI PIN only authorizes outgoing debits.' },
        },
        {
          tag: 'flag', icon: 'siren',
          title: 'Red Flags: Urgency, Secrecy & Unverified Links',
          summary: 'Caller insists "stay on the line, don’t tell family" or sends a lookalike domain like `bank-kyc.xyz`.',
          goal: 'Name two red flags that immediately expose a fraud call or SMS.',
          hint: 'Watch for artificial panic, isolation, and domains ending in weird extensions before the first `/`.',
          keywords: ['urgent', 'panic', 'secret', 'domain', 'link', 'unknown', 'hang'],
          drill: { q: 'Why do scammers demand you stay on the call and tell nobody?', opts: [{ l: 'Calling your family or bank directly breaks the lie', ok: true }, { l: 'Mobile signals drop otherwise', ok: false }], exp: 'Urgency prevents verification.' },
        },
        {
          tag: 'safe', icon: 'shield',
          title: 'Safe Action: Disconnect, Callback & Check Bank App',
          summary: 'Hang up, dial your relative’s saved number + family safe-word, and check real bank history—not screenshots.',
          goal: 'State the exact 2-step verification you run before trusting any payment or emergency call.',
          hint: 'Which app proves money arrived, and which number proves who called?',
          keywords: ['hang', 'saved', 'call', 'bank', 'app', 'safe', 'word', 'verify'],
          drill: { q: 'Customer shows a green "Paid" screenshot. What is the only reliable check?', opts: [{ l: 'Open your own UPI/bank app history', ok: true }, { l: 'Trust the screenshot timestamp', ok: false }], exp: 'Screenshots are trivially faked.' },
        },
        {
          tag: 'concept', icon: 'lightbulb',
          title: 'Golden Hour Rule: Dial 1930 Immediately',
          summary: 'If any debit occurs, calling cyber helpline 1930 + freezing via your bank within 1 hour helps block mule accounts.',
          goal: 'Explain why reporting within the first hour makes recovery far more likely.',
          hint: 'What can banks do to the recipient account if you call 1930 right away?',
          keywords: ['1930', 'freeze', 'bank', 'fast', 'hour', 'report', 'cyber'],
          drill: { q: 'Fastest action after an accidental fraud debit?', opts: [{ l: 'Call 1930 and alert your bank immediately', ok: true }, { l: 'Wait 48 hours to see if it reverses', ok: false }], exp: 'Immediate reporting enables lien/freeze on mule accounts.' },
        },
        {
          tag: 'safe', icon: 'shield',
          title: 'Family Drill: Set an Offline Safe-Word Today',
          summary: 'Pick one quirky phrase never shared online so parents and elders can verify real emergencies in 5 seconds.',
          goal: 'Design one rule for choosing a safe-word an AI scraper cannot guess.',
          hint: 'Why avoid pet names or birthdays visible on Instagram?',
          keywords: ['offline', 'private', 'family', 'safe', 'word', 'secret'],
          drill: { q: 'Best family safe-word?', opts: [{ l: 'An offline phrase shared in person only', ok: true }, { l: 'Your public birthday', ok: false }], exp: 'Offline secrets cannot be scraped.' },
        },
      ],
      teach_back_prompt: 'In one sentence, what core habit protects you from AI voice, QR, and phishing scams?',
      teach_back_keywords: ['pin', 'verify', 'hang', 'saved', 'bank', 'never', '1930'],
    };
  } else if (lower.includes('rag') || lower.includes('latency') || lower.includes('p99') || lower.includes('fde') || lower.includes('agent')) {
    base = {
      topic_title: 'Debug p99 Latency Spikes in a RAG + Tool Agent',
      clarity_check: null,
      steps: [
        {
          tag: 'concept', icon: 'magnifier',
          title: 'Decompose Trace Spans (Embed vs DB vs Tool vs LLM)',
          summary: 'Measure p50/p95/p99 per span before touching prompts or scaling replicas blindly.',
          goal: 'Explain why span-level p99 breakdown comes before prompt or infra tuning.',
          hint: 'If p50 is 900ms and p99 is 4.2s, how do you know whether Vector DB or Tool HTTP is guilty?',
          keywords: ['span', 'trace', 'p99', 'measure', 'isolate', 'ttft', 'bottleneck'],
          drill: { q: 'First step when p99 jumps from 900ms to 4.2s?', opts: [{ l: 'Inspect per-span p95/p99 latency breakdown', ok: true }, { l: 'Double LLM temperature', ok: false }], exp: 'Trace spans isolate the exact slow hop.' },
        },
        {
          tag: 'flag', icon: 'siren',
          title: 'Red Flag: Post-Filtering & Prompt Token Bloat',
          summary: 'High top-K without metadata pre-filters slows HNSW scans and inflates LLM Time-To-First-Token.',
          goal: 'Explain how oversized top-K and missing pre-filters hit both retrieval and TTFT.',
          hint: 'What happens when 40 unranked chunks (~18k tokens) hit the reasoner?',
          keywords: ['filter', 'prefilter', 'token', 'top', 'k', 'ttft', 'index', 'chunk'],
          drill: { q: 'Why does post-filtering spike retrieval latency?', opts: [{ l: 'Scans huge candidate sets only to discard most results', ok: true }, { l: 'Compresses prompt tokens', ok: false }], exp: 'Pre-filtering bounds candidate traversal.' },
        },
        {
          tag: 'trick', icon: 'scammer',
          title: 'Trap: Sequential Tool Waterfalls & Retry Storms',
          summary: 'Awaiting independent tool APIs sequentially with long timeouts multiplies tail latency.',
          goal: 'State how to fix sequential tool waterfalls and unbounded retries.',
          hint: 'When the model asks for 2 independent tools in one turn, how should the orchestrator run them?',
          keywords: ['parallel', 'concurrent', 'async', 'timeout', 'retry', 'circuit'],
          drill: { q: 'Best execution for 2 independent tool calls?', opts: [{ l: 'Concurrent dispatch with strict per-tool timeouts', ok: true }, { l: 'Sequential with 5 retries each', ok: false }], exp: 'Parallelism cuts multiplicative wait.' },
        },
        {
          tag: 'safe', icon: 'shield',
          title: 'Safe Action: Stream Synthesis Tokens (SSE)',
          summary: 'Stream progress events during tool execution and stream final tokens immediately to slash perceived latency.',
          goal: 'Explain how SSE token streaming changes user-perceived latency.',
          hint: 'Compare waiting 3s for full JSON vs seeing the first token in 400ms.',
          keywords: ['stream', 'sse', 'ttft', 'perceived', 'first token', 'progress'],
          drill: { q: 'What improves immediately with token streaming?', opts: [{ l: 'Time-To-First-Token and perceived speed', ok: true }, { l: 'Vector cosine similarity', ok: false }], exp: 'Users see output as it generates.' },
        },
        {
          tag: 'concept', icon: 'rocket',
          title: 'Regression Gate: Synthetic p99 Canary Budget',
          summary: 'Add trace-span assertions to CI/canary so prompt growth never silently regresses p99.',
          goal: 'Name one quantitative gate you put on a 5% canary rollout.',
          hint: 'Which metric triggers automatic rollback?',
          keywords: ['canary', 'budget', 'threshold', 'p99', 'rollback', 'eval'],
          drill: { q: 'When should a canary auto-rollback?', opts: [{ l: 'When p99 latency or 5xx breaches SLA budget', ok: true }, { l: 'Only after 100% rollout', ok: false }], exp: 'Canary budgets bound blast radius.' },
        },
      ],
      teach_back_prompt: 'In one sentence, how do you systematically isolate and cut p99 latency in a RAG + tool agent?',
      teach_back_keywords: ['span', 'trace', 'parallel', 'timeout', 'filter', 'stream', 'p99'],
    };
  } else {
    const clean = (payload.text || 'Uploaded Notes').replace(/["<>`]/g, '').slice(0, 48).trim();
    base = {
      topic_title: clean || 'Visual Topic Breakdown',
      clarity_check: payload.image_b64 || clean.length < 22
        ? { question: payload.clarification ? null : `Quick check: Break down "${clean}" as a practical ${payload.depth || 'task_ready'} guide?` }
        : null,
      steps: [
        {
          tag: 'concept', icon: 'lightbulb',
          title: 'Frame the Starting State & Goal',
          summary: `Clarify what "${clean}" begins with and what success looks like.`,
          goal: `Explain in plain words what problem "${clean}" is solving.`,
          hint: 'Name the input condition and the desired outcome before jumping to answers.',
          keywords: [],
          drill: { q: 'What makes a problem framing clear?', opts: [{ l: 'Naming starting state, constraint, and success goal', ok: true }, { l: 'Guessing the final answer first', ok: false }], exp: 'Clear constraints prevent solving the wrong problem.' },
        },
        {
          tag: 'flag', icon: 'siren',
          title: 'Spot the Primary Trap or Constraint',
          summary: 'Expose the most common mistake, bottleneck, or misleading assumption.',
          goal: 'Identify the main trap or constraint that breaks naive attempts here.',
          hint: 'Ask: where do beginners usually slip up on this step?',
          keywords: [],
          drill: { q: 'Why spot traps before executing?', opts: [{ l: 'It exposes hidden failure modes early', ok: true }, { l: 'It skips the need to verify', ok: false }], exp: 'Early trap detection prevents rework.' },
        },
        {
          tag: 'trick', icon: 'magnifier',
          title: 'Trace the Core Mechanism',
          summary: 'Connect cause and effect step-by-step instead of memorizing surface rules.',
          goal: 'Explain *why* the previous constraint leads to the core mechanism.',
          hint: 'Use "because" to link Step 2 to Step 3.',
          keywords: [],
          drill: { q: 'What proves real understanding?', opts: [{ l: 'Explaining the causal "because" between steps', ok: true }, { l: 'Repeating the title word-for-word', ok: false }], exp: 'Causal reasoning transfers to new problems.' },
        },
        {
          tag: 'safe', icon: 'shield',
          title: 'Run Final Verification Check',
          summary: 'Apply one concrete sanity check against edge cases before trusting the result.',
          goal: 'State one quick test you run to verify your answer.',
          hint: 'How can you double-check this in 10 seconds?',
          keywords: [],
          drill: { q: 'Best verification habit?', opts: [{ l: 'Check one concrete boundary case or source', ok: true }, { l: 'Skip checking if it looks neat', ok: false }], exp: 'Boundary checks catch subtle errors.' },
        },
        {
          tag: 'concept', icon: 'rocket',
          title: 'Generalize the Reusable Rule',
          summary: 'Turn this specific example into a repeatable rule you can apply tomorrow.',
          goal: 'Summarize how you would apply this pattern to a harder variation.',
          hint: 'Strip away specific numbers—what principle stays true?',
          keywords: [],
          drill: { q: 'Why generalize after solving?', opts: [{ l: 'So you can handle unseen variations confidently', ok: true }, { l: 'To memorize one exact answer', ok: false }], exp: 'Principles scale across scenarios.' },
        },
      ],
      teach_back_prompt: `In one sentence, summarize the core rule behind "${clean}".`,
      teach_back_keywords: [],
    };
  }

  const steps = base.steps.slice(0, count).map((s, i) => ({ ...s, id: i + 1 }));
  return {
    topic_title: base.topic_title,
    clarity_check: base.clarity_check,
    steps,
    teach_back_prompt: base.teach_back_prompt,
    teach_back_keywords: base.teach_back_keywords,
  };
}

function buildMockCheckStep(payload) {
  const step = state.analysis?.steps?.[payload.milestone_id - 1];
  const attempt = (payload.attempt || '').trim();
  if (payload.request_hint) {
    return { hint: step?.hint || 'Look at the previous step—what condition must hold?' };
  }
  const lower = attempt.toLowerCase();
  const weak = attempt.length < 10 || ['idk', 'test', 'help', 'skip', '?'].includes(lower);
  const hasKw = !step?.keywords?.length || step.keywords.some((k) => lower.includes(k));
  const fails = state.failCounts[payload.milestone_id - 1] || 0;

  if (weak || (!hasKw && attempt.length < 24)) {
    return {
      passed: false,
      needs_micro_drill: fails + 1 >= 2,
      feedback: fails + 1 >= 2
        ? 'Try the quick 30s check below to lock in the concept, then retry.'
        : 'Good start—tie your reasoning directly to the rule in this step, or tap Hint.',
    };
  }
  return { passed: true, needs_micro_drill: false, feedback: 'Verified! Next step unlocked.' };
}

function buildMockTeachBack(payload) {
  const r = (payload.response || '').trim();
  if (r.length < 15) {
    return { mastered: false, score: 2, feedback: 'Too short—state the rule and safe action in one complete sentence.' };
  }
  const kws = state.analysis?.teach_back_keywords || [];
  const hits = kws.filter((k) => r.toLowerCase().includes(k)).length;
  const score = kws.length === 0 ? 5 : hits >= 2 ? 5 : 4;
  return { mastered: true, score, feedback: 'Clear synthesis! Check your Misconception Radar on the left.' };
}
