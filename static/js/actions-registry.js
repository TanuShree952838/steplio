/* Wires every data-action name used in the markup to its function. Loaded after all feature modules.
   Add a new interactive control by registering its function here and using data-action in the partial. */
StepcheckActions.register({
  // navigation and home
  goHome: (clear) => goHome(clear), setDuration: (m) => setDuration(m), setDepth: (d) => setDepth(d),
  prefillChip: (t, m, d) => prefillChip(t, m, d), setCanvasView: (v) => setCanvasView(v),
  pickImage: () => document.getElementById('image-file-input').click(), clearUploadedImage: () => clearUploadedImage(),
  submitOnCtrlEnter: (c) => { const e = c.event; if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') handleAnalyze(); },
  // analyze and errors
  handleAnalyze: () => handleAnalyze(), retryAnalyze: () => retryAnalyze(), hideError: () => hideError(), loadSampleBreakdown: () => loadSampleBreakdown(),
  learnWhyInHome: () => learnWhyInHome(),
  // clarity banner
  toggleClarityEdit: (on) => toggleClarityEdit(on), submitClarityCorrection: () => submitClarityCorrection(), confirmClarity: () => confirmClarity(),
  // diagram
  zoomDiagram: (d) => zoomDiagram(d), resetDiagramView: () => resetDiagramView(), toggleMermaidSource: () => toggleMermaidSource(), copyMermaidSource: () => copyMermaidSource(),
  // coach
  handleTeachBack: () => handleTeachBack(), retryTeachBack: () => retryTeachBack(), improveExplanationInPromptLab: () => improveExplanationInPromptLab(),
  answerMicroDrill: (i, o) => answerMicroDrill(i, o), handleHint: (i) => handleHint(i), handleCheckStep: (i) => handleCheckStep(i),
  showMicroDrill: (i) => { state.microDrillVisible[i] = true; renderMilestones(); },
  setAttempt: (i, c) => { state.attempts[i] = c.el.value; },
  // go deeper
  setResourceCost: (free) => setResourceCost(free), setAutoPaidFromInput: (c) => setAutoPaid(c.el.checked),
  // prompt lab
  handleUpgradePrompt: () => handleUpgradePrompt(), copyGoldPrompt: () => copyGoldPrompt(), applyPromptTemplate: (k) => applyPromptTemplate(k),
  setPromptIdea: (c) => { state.promptLab.idea = c.el.value; }, setPromptCustomRole: (c) => { state.promptLab.customRole = c.el.value; },
  // english coach and baby speech
  toggleRealSentence: () => toggleRealSentence(), startSayItCheck: () => startSayItCheck(),
  speakCurrentWord: (r) => speakCurrentWord(r), speakCurrentSentence: (r) => speakCurrentSentence(r),
  evaluateManualInput: () => evaluateSpokenText(document.getElementById('en-manual-input').value),
  speakVocabExample: (i) => speakText(VOCAB_DECK[i].ex, 0.95), speakRoutine: (i) => speakText(BABY_STAGES[babyKey].routines[i].say, 0.85),
});
