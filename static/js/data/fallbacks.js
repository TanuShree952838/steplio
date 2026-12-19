/* Sample breakdowns for the four starter topics.
 * Used when the AI endpoint is slow or down, so a full lesson is always one click away.
 * Same shape as /api/analyze. Reviewed by hand: general guidance, not medical or legal advice. */
(function () {
  'use strict';

  const ENGLISH = {
    topic_title: 'Spoken English: Pronunciation, Stress & Everyday Vocab',
    clarity_check: null,
    steps: [
      {
        tag: 'concept', icon: 'lightbulb',
        title: 'Syllables: Break a Word Into Beats',
        summary: 'Every syllable has one vowel sound. "Pro-nun-ci-a-tion" has five beats; saying them one at a time makes long words easy.',
        goal: 'Explain how counting beats helps you say an unfamiliar long word.',
        hint: 'Clap once per vowel sound. How many claps does "vocabulary" get?',
        keywords: ['syllable', 'beat', 'clap', 'vowel', 'split', 'break'],
        drill: { q: 'How many syllables are in "vo-cab-u-lar-y"?', opts: [{ l: 'Five', ok: true }, { l: 'Three', ok: false }, { l: 'Seven', ok: false }], exp: 'One vowel sound per beat: vo, cab, u, lar, y.' },
      },
      {
        tag: 'trick', icon: 'magnifier',
        title: 'Word Stress: One Beat Is Louder',
        summary: 'English stresses one syllable per word: "PHO-to-graph" but "pho-TOG-ra-phy". Wrong stress is the most common reason a correct word is misheard.',
        goal: 'Say why moving the stress can change how a word is understood.',
        hint: 'Compare "PRE-sent" (a gift) and "pre-SENT" (to give). What changed?',
        keywords: ['stress', 'loud', 'emphasis', 'meaning', 'syllable', 'change'],
        drill: { q: 'Where is the stress in "photography"?', opts: [{ l: 'pho-TOG-ra-phy', ok: true }, { l: 'PHO-to-gra-phy', ok: false }, { l: 'pho-to-GRA-phy', ok: false }], exp: 'The stress moves to the second syllable when the ending -graphy is added.' },
      },
      {
        tag: 'flag', icon: 'siren',
        title: 'Watch Out: V/W, Schwa and Silent Letters',
        summary: 'Common slips: "very" vs "wary" (v vs w), the soft "uh" (schwa) in unstressed syllables, and silent letters in words like "knife", "Wednesday" and "comfortable".',
        goal: 'Name one sound pattern you will check before you say a new word.',
        hint: 'Which letters do you write but not say in "Wednesday"?',
        keywords: ['silent', 'schwa', 'v', 'w', 'sound', 'letter'],
        drill: { q: 'Which letter is silent in "knife"?', opts: [{ l: 'k', ok: true }, { l: 'f', ok: false }, { l: 'i', ok: false }], exp: 'The k is silent: it sounds like "nife".' },
      },
      {
        tag: 'safe', icon: 'rocket',
        title: 'Practice Loop: Listen, Say, Compare',
        summary: 'Hear the word, say it out loud, listen to yourself, and compare. Do this with five new words a day, each used in your own sentence, so they stay in memory.',
        goal: 'Describe a daily routine of listen, say and compare that you could keep up.',
        hint: 'What do you do after you say the word, to know if it matched?',
        keywords: ['listen', 'repeat', 'record', 'compare', 'sentence', 'daily'],
        drill: { q: 'What makes a new word stick fastest?', opts: [{ l: 'Using it in your own sentence out loud', ok: true }, { l: 'Reading the meaning once', ok: false }], exp: 'Using a word actively builds memory far better than recognising it.' },
      },
    ],
    teach_back_prompt: 'In one sentence, how would you learn to say a new long word correctly?',
    teach_back_keywords: ['syllable', 'stress', 'listen', 'repeat', 'sentence'],
  };

  const BABY = {
    topic_title: 'Baby & Newborn Speech (0–36 months)',
    clarity_check: null,
    steps: [
      {
        tag: 'concept', icon: 'lightbulb',
        title: '0–6 Months: Listening, Cooing and Turn-Taking',
        summary: 'Babies learn language by listening to you. Cooing starts around 2 months. Talk during feeding, nappy changes and baths, and pause so your baby can "answer".',
        goal: 'Explain why talking to a baby who cannot talk yet still matters.',
        hint: 'What does a baby need to hear thousands of times before a first word?',
        keywords: ['talk', 'listen', 'respond', 'pause', 'sing', 'daily'],
        drill: { q: 'What is the best thing to do when a 3-month-old coos at you?', opts: [{ l: 'Coo back and pause for their turn', ok: true }, { l: 'Ignore it until they use words', ok: false }], exp: 'Back-and-forth "conversations" are the foundation for speech.' },
      },
      {
        tag: 'trick', icon: 'magnifier',
        title: '6–12 Months: Babbling and Pointing',
        summary: 'Around 6 to 9 months, babies babble ("ba-ba", "ma-ma") and by 12 months many respond to their name and wave or point. Name what they look at: "That is a dog!"',
        goal: 'Say how you would respond to babbling and pointing to build vocabulary.',
        hint: 'When your baby points at something, what words can you add?',
        keywords: ['name', 'point', 'babble', 'repeat', 'label', 'respond'],
        drill: { q: 'Your baby points at a cup. What helps most?', opts: [{ l: 'Say "Cup! You want the cup?"', ok: true }, { l: 'Hand it over silently', ok: false }], exp: 'Naming the thing they show interest in is how words connect to objects.' },
      },
      {
        tag: 'safe', icon: 'shield',
        title: '12–36 Months: First Words to Short Sentences',
        summary: 'Typically, first words arrive near 12 months, two-word phrases ("more milk") near 2 years, and short sentences by 3. Expand what they say: "Milk!" becomes "Yes, more milk please."',
        goal: 'Give one example of expanding a toddler\'s words into a fuller sentence.',
        hint: 'Repeat what your child said, then add one or two words.',
        keywords: ['expand', 'repeat', 'add', 'sentence', 'words', 'read'],
        drill: { q: 'A toddler says "car go". A good reply is:', opts: [{ l: '"Yes, the car is going fast!"', ok: true }, { l: '"No, say it properly"', ok: false }], exp: 'Expanding models correct language without making the child feel corrected.' },
      },
      {
        tag: 'flag', icon: 'siren',
        title: 'When to Ask a Professional',
        summary: 'Children develop at different speeds. Talk to your paediatrician or a speech-language therapist if there is no babbling by about 12 months, no words by about 18 months, or if your child loses skills they once had, or if you are simply worried.',
        goal: 'Name two signs that mean you should ask a professional, and what you would do.',
        hint: 'Which check would you do if your child has no babbling at all by their first birthday?',
        keywords: ['doctor', 'paediatrician', 'pediatrician', 'therapist', 'worry', 'no words', 'hearing'],
        drill: { q: 'A 12-month-old has not babbled at all. What is a sensible step?', opts: [{ l: 'Book a check-up, including hearing', ok: true }, { l: 'Wait a year and see', ok: false }], exp: 'Early checks matter, and hearing is the first thing worth ruling out. This is general information, not medical advice.' },
      },
    ],
    teach_back_prompt: 'In one sentence, what is the most useful daily habit for helping a baby learn to speak?',
    teach_back_keywords: ['talk', 'name', 'respond', 'read', 'expand', 'listen'],
  };

  // Keys match the four starter chips on the home screen.
  const TOPICS = {
    scam: { label: 'Spot an AI / UPI scam', text: 'Spot an AI voice clone or UPI QR payment scam', minutes: 15, depth: 'beginner',
      build: (m) => window.buildMockAnalysis({ text: 'Spot an AI voice clone or UPI QR payment scam', minutes: m }) },
    english: { label: 'English & vocab', text: 'Practice English pronunciation, syllable stress & daily vocab', minutes: 15, depth: 'beginner', build: () => ENGLISH },
    baby: { label: 'Newborn speech', text: 'Baby & newborn speech routines (0–36 months)', minutes: 15, depth: 'beginner', build: () => BABY },
    fde: { label: 'AI / FDE debug', text: 'Debug p99 latency spikes in a RAG + tool-calling agent', minutes: 15, depth: 'pro',
      build: (m) => window.buildMockAnalysis({ text: 'Debug p99 latency spikes in a RAG + tool-calling agent', minutes: m }) },
  };

  function guessKey(text) {
    const t = String(text || '').toLowerCase();
    if (/upi|scam|fraud|voice clone|kyc|phish|otp|arrest/.test(t)) return 'scam';
    if (/pronunc|english|vocab|syllable/.test(t)) return 'english';
    if (/baby|newborn|toddler|infant|speech/.test(t)) return 'baby';
    if (/rag|latency|p99|agent|fde|debug/.test(t)) return 'fde';
    return 'scam';
  }

  // Always returns a fresh deep copy trimmed to the requested time.
  function getFallbackBreakdown(textOrKey, minutes) {
    const key = TOPICS[textOrKey] ? textOrKey : guessKey(textOrKey);
    const mins = minutes || TOPICS[key].minutes;
    const data = JSON.parse(JSON.stringify(TOPICS[key].build(mins)));
    const want = mins <= 5 ? 3 : mins >= 30 ? 5 : 4;
    data.steps = data.steps.slice(0, Math.min(want, data.steps.length)).map((s, i) => Object.assign({}, s, { id: i + 1 }));
    return data;
  }

  window.StepcheckFallbacks = { TOPICS, guessKey, getFallbackBreakdown };
})();
