/* Single shared UI state object and the small helpers that read or reset it. */
// -----------------------------------------------------------------------
// 3. STATE + LOCALSTORAGE STREAK
// -----------------------------------------------------------------------
// Streaks come from real completion timestamps (static/js/history.js).
function loadStreak() {
  return { count: window.StepcheckHistory ? window.StepcheckHistory.streaks().current : 0 };
}
// The English coach has no lesson to complete; a good say-it check counts as a day of practice.
function bumpStreak() {
  if (window.StepcheckHistory) window.StepcheckHistory.recordPractice('english', 'Spoken English practice');
}

const state = {
  durationMinutes: 15,
  depthLevel: 'task_ready',
  inputText: '',
  imageB64: null,
  imageName: '',
  analysis: null,
  isSample: false,
  lastAnalyze: null,
  sessionId: null,
  teachBackMastered: false,
  teachBackScore: null,
  currentNodeIdx: 0,
  triedOptions: [], chosenOption: [],       // scenario steps: wrong picks so far, and the right one once found
  aiPlanOpen: { lesson: false, prompt: false },   // the "How AI approached this" panels start closed
  viewIdx: 0,            // the step on screen (can be one already finished); currentNodeIdx is the first one still open
  summaryOpen: false,
  railOpen: false,
  hintLevel: [],
  tryOpen: [],
  revealed: [],
  flowSeen: [],
  burstSeen: [],
  completedNodes: [],
  attempts: [],
  hintsShown: [],
  stepFeedback: [],
  failCounts: [],
  usedHintOrRetry: [],
  microDrillVisible: [],
  teachBackDone: false,
  clarityDismissed: false,
  canvasView: 'lesson',
  showMermaidRaw: false,
  zoom: 1,
  panX: 0,
  panY: 0,
  libCategory: 'all',
  libQuery: '',
  promptLab: {
    idea: 'Check if a suspicious WhatsApp/SMS message or call is a fraud',
    role: 'Cyber Safety Advisor',
    customRole: '',
    depth: 'Beginner',
    format: 'Visual Steps',
    tone: 'Simple English',
    guardrails: ['Ask before guessing', 'No hallucinations / say "I don\'t know"', 'Give examples'],
    result: null,
  },
};
