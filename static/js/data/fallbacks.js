/* Sample breakdowns for the four starter topics.
 * Used when the AI endpoint is slow or down, so a full lesson is always one click away.
 * Same shape as /api/analyze. Reviewed by hand: general guidance, not medical or legal advice. */
(function () {
  'use strict';

  const ENGLISH = {
    topic_title: 'Spoken English: Pronunciation, Stress & Everyday Vocab',
    clarity_check: null,
    story_frames: [
      {
        "title": "A song with no drum",
        "metaphor": "A song with no clear drum beat is hard to follow. A word said with flat stress is the same: listeners lose the rhythm.",
        "svg_scene": "music",
        "caption": "Listeners follow the beat of a word."
      },
      {
        "title": "Clap the beats",
        "metaphor": "A teacher claps once for each syllable, so the learner hears where the loud beat falls.",
        "svg_scene": "teacher",
        "caption": "Split into beats, then stress one."
      },
      {
        "title": "Listen, say, compare",
        "metaphor": "Each day the learner listens to a word, says it, and compares it with the original.",
        "svg_scene": "library",
        "caption": "A few minutes a day beats one long session a week."
      }
    ],
    ai_plan: {
      "steps": [
        "Start with the smallest unit, the syllable, because every later skill builds on it.",
        "Add word stress, the biggest reason a correct word is misheard.",
        "Name the common slips (v/w, schwa, silent letters) as a quick checklist.",
        "Finish with a daily practice loop the learner can keep up.",
        "Give every step an everyday comparison, a hidden-answer question and three hints."
      ],
      "tradeoff": "Teaching sounds in a fixed order is less personal than a diagnostic test of the learner's accent, but it works for everyone without recording their voice. I chose a universal path over a personalised one that needs audio.",
      "pitch_30s": "Steplio teaches pronunciation from beats to stress to a daily routine, one small step at a time. It asks me to explain each idea rather than just reading it, and nothing leaves my device."
    },
        steps: [
      {
        tag: 'concept', icon: 'lightbulb',
        title: 'Syllables: Break a Word Into Beats',
        summary: 'Every syllable has one vowel sound. "Pro-nun-ci-a-tion" has five beats; saying them one at a time makes long words easy.',
        goal: 'Explain how counting beats helps you say an unfamiliar long word.',
        hint: 'Clap once per vowel sound. How many claps does "vocabulary" get?',
        concept: "A syllable is one beat of a word, and every beat has exactly one vowel sound. Long words feel hard because we try to say them all at once. Split them into beats, say one beat at a time, then speed up.",
        analogy: "It is like clapping to a song: you do not clap the whole song at once, you clap one beat at a time.",
        key_point: "One vowel sound is one beat.",
        visual_flow: [{ icon: 'book', label: "Long word", kind: 'start' }, { icon: 'ear', label: "Find the vowel sounds", kind: 'step' }, { icon: 'repeat', label: "Say beat by beat", kind: 'step' }, { icon: 'check', label: "Say it smoothly", kind: 'good' }],
        hints: ["Think of clapping to music. What are you counting?", "Clue: count vowel SOUNDS, not letters. How many are in \"vocabulary\"?", "Walkthrough: vo-cab-u-lar-y has five vowel sounds, so five beats. Say each one slowly, then join them faster."],
        explain: "Counting beats (one per vowel sound) splits a long word into small parts you can say one at a time and then blend. That makes unfamiliar words much easier.",
        mode: "teach_first",
        mini_article: {"headline": "Break a word into beats", "paragraphs": ["A **syllable** is one beat of a word, and each beat has exactly one **vowel sound**. “Cat” has one beat; “banana” has three: ba-na-na.", "Long words feel hard because we try to say them all at once. Split them into beats, say each beat slowly, then blend them. Count vowel *sounds*, not letters: “cake” has two vowel letters but only one vowel sound, so it is one beat.", "This one habit makes unfamiliar words, even technical ones, much easier. Try it on a long word you avoid, such as “refrigerator” (re-frig-er-a-tor): five easy beats. Say each beat clearly first and speed will come later."], "bullets": ["One vowel sound is one beat", "Say beat by beat, then blend", "Count sounds, not letters"]},
        theory_vs_practice: {"rule_name": "One vowel sound, one syllable", "in_theory": "In phonology a syllable is built around a vowel sound (its nucleus), with optional consonants before and after it.", "in_practice": "People say: “Clap it out: how many beats?”"},
        check: {"question": "Explain how counting beats helps you say an unfamiliar long word.", "options_or_rubric": ["One vowel sound per beat", "Split, say slowly, blend", "Count sounds not letters"], "correct_explanation": "Each syllable has one vowel sound, so counting vowel sounds splits the word into small beats you can say one at a time and then blend. “Vo-cab-u-lar-y” has five, so it is five easy chunks.", "common_mistake_explanation": "Counting vowel letters instead of vowel sounds gives wrong answers (“cake” has two letters but one beat), and trying to say the whole word in one go is exactly why it feels hard."},
        keywords: ['syllable', 'beat', 'clap', 'vowel', 'split', 'break'],
        drill: { q: 'How many syllables are in "vo-cab-u-lar-y"?', opts: [{ l: 'Five', ok: true }, { l: 'Three', ok: false }, { l: 'Seven', ok: false }], exp: 'One vowel sound per beat: vo, cab, u, lar, y.' },
      },
      {
        tag: 'trick', icon: 'magnifier',
        title: 'Word Stress: One Beat Is Louder',
        summary: 'English stresses one syllable per word: "PHO-to-graph" but "pho-TOG-ra-phy". Wrong stress is the most common reason a correct word is misheard.',
        goal: 'Say why moving the stress can change how a word is understood.',
        hint: 'Compare "PRE-sent" (a gift) and "pre-SENT" (to give). What changed?',
        concept: "In English, one syllable in each word is said louder, longer and higher. Move it and the word can sound different or even change meaning: PRE-sent is a gift, pre-SENT is to give. Listeners often miss a correct word said with the wrong stress.",
        analogy: "Stress is like the loud drum beat in a song: the other beats are still there, but the drum tells you where the rhythm is.",
        key_point: "Stress the right beat or you may not be understood.",
        visual_flow: [{ icon: 'book', label: "PRE-sent (a gift)", kind: 'step' }, { icon: 'ear', label: "pre-SENT (to give)", kind: 'step' }, { icon: 'warning', label: "Wrong stress confuses", kind: 'warn' }, { icon: 'check', label: "Check stress in a dictionary", kind: 'good' }],
        hints: ["Say both \"present\" words out loud. Which part got louder?", "Clue: the spelling is the same, so what carries the difference in meaning?", "Walkthrough: say PRE-sent, then pre-SENT. Only the loud beat moved, and the meaning moved with it. So stress can change how a word is understood."],
        explain: "Moving the stress changes how the word sounds and can change its meaning (PRE-sent vs pre-SENT). Listeners may not recognise a word with the wrong stress, even if every sound is right.",
        mode: "scenario_star",
        mini_article: {"headline": "One beat is louder", "paragraphs": ["English stresses **one syllable per word**: it is said louder, longer and slightly higher. Learners often give every syllable equal weight.", "Wrong stress is the most common reason a correct word is misheard, because listeners recognise words by their rhythm first. Some pairs even change meaning with stress: **PRE**-sent (a gift) and pre-**SENT** (to show).", "When you learn a new word, learn where its stress falls together with its spelling."], "bullets": ["One stressed syllable per word", "Stress can change meaning", "Learn stress with the spelling"]},
        situation: {"context": "You tell a colleague, “I will PRE-sent my report tomorrow.” They look puzzled and ask, “A report as a gift?”", "dilemma": "What went wrong, and how do you fix it?", "options": [{"text": "You spoke too quietly, so just say it louder", "ok": false, "why": "Volume is not the issue. The stress landed on the wrong syllable, which made the word sound like the noun, “a gift”."}, {"text": "The stress was on the wrong syllable. As a verb it is pre-SENT", "ok": true, "why": "The noun is stressed on the first syllable (PRE-sent, a gift) and the verb on the second (pre-SENT, to show). Moving the stress changed the word your colleague heard."}, {"text": "Use a harder word instead", "ok": false, "why": "A harder word would not help. The problem is stress, not vocabulary."}]},
        theory_vs_practice: {"rule_name": "Word stress", "in_theory": "Lexical stress is the prominence of one syllable in a word. It is part of a word's sound pattern and can distinguish noun and verb pairs.", "in_practice": "People say: “Which part do I say louder?”"},
        check: {"question": "Say why moving the stress can change how a word is understood.", "options_or_rubric": ["One syllable is louder", "Listeners recognise rhythm first", "Noun and verb pairs differ"], "correct_explanation": "Listeners recognise a word by its rhythm, so moving the stress can make it sound like a different word. PRE-sent is a gift, while pre-SENT means to show.", "common_mistake_explanation": "Many learners think stress is only about volume or style. It is part of the word itself, so a correct set of sounds with the wrong stress can still be misheard."},
        keywords: ['stress', 'loud', 'emphasis', 'meaning', 'syllable', 'change'],
        drill: { q: 'Where is the stress in "photography"?', opts: [{ l: 'pho-TOG-ra-phy', ok: true }, { l: 'PHO-to-gra-phy', ok: false }, { l: 'pho-to-GRA-phy', ok: false }], exp: 'The stress moves to the second syllable when the ending -graphy is added.' },
      },
      {
        tag: 'flag', icon: 'siren',
        title: 'Watch Out: V/W, Schwa and Silent Letters',
        summary: 'Common slips: "very" vs "wary" (v vs w), the soft "uh" (schwa) in unstressed syllables, and silent letters in words like "knife", "Wednesday" and "comfortable".',
        goal: 'Name one sound pattern you will check before you say a new word.',
        hint: 'Which letters do you write but not say in "Wednesday"?',
        concept: "Three common slips: mixing v and w (very and wary), saying every vowel clearly instead of the soft \"uh\" sound (schwa) in unstressed syllables, and saying letters that are silent, like the k in knife. Check these three before you say a new word.",
        analogy: "It is like checking mirrors, blind spot and signal before changing lanes: three quick checks stop most mistakes.",
        key_point: "Check v/w, schwa and silent letters first.",
        visual_flow: [{ icon: 'book', label: "New word", kind: 'start' }, { icon: 'search', label: "Check v and w", kind: 'step' }, { icon: 'ear', label: "Soften unstressed vowels", kind: 'step' }, { icon: 'flag', label: "Skip silent letters", kind: 'good' }],
        hints: ["Think about the three checks before a lane change. What are the three things to check here?", "Clue: which letters do you write but not say in \"knife\" or \"Wednesday\"?", "Walkthrough: v uses teeth on the lip, w uses rounded lips; unstressed syllables use a soft \"uh\"; silent letters (k in knife) are not pronounced. Pick one and say how you will check it."],
        explain: "Name one of the checks: v versus w mouth shape, the soft schwa in unstressed syllables, or silent letters like the k in knife. Looking at the word for these before you say it avoids the most common slips.",
        mode: "teach_first",
        mini_article: {"headline": "Three slips that cause most mix-ups", "paragraphs": ["Three slips cause most misunderstandings. **V and W** are different mouth shapes: for v your top teeth touch your lower lip (“very”), for w your lips round (“wary”).", "The **schwa**, a soft “uh”, is the most common English vowel sound. It appears in unstressed syllables, like the “a” in “about” or the “e” in “taken”. And some letters are **silent**: the k in “knife” and the d in “Wednesday”.", "Check these three before you say a new word. It takes seconds, and over a few weeks the checks become automatic, so people understand you the first time. Start with just one pattern this week, the one you slip on most."], "bullets": ["v and w are different shapes", "Soften unstressed vowels to a schwa", "Skip silent letters"]},
        theory_vs_practice: {"rule_name": "Pre-flight pronunciation check", "in_theory": "These map to a phoneme contrast (/v/ versus /w/), vowel reduction to schwa in unstressed syllables, and letters in the spelling that carry no sound.", "in_practice": "People say: “Check v and w, soften the weak vowels, skip the silent letters.”"},
        check: {"question": "Name one sound pattern you will check before you say a new word, and what you will do.", "options_or_rubric": ["v versus w", "Schwa in weak syllables", "Silent letters"], "correct_explanation": "Look for v and w mouth shapes, the soft schwa in unstressed syllables, and silent letters such as the k in knife. Checking before you speak avoids the most common slips.", "common_mistake_explanation": "Saying every letter exactly as it is written is the usual mistake: English spelling is not a sound map, so silent letters and weak vowels have to be checked first."},
        keywords: ['silent', 'schwa', 'v', 'w', 'sound', 'letter'],
        drill: { q: 'Which letter is silent in "knife"?', opts: [{ l: 'k', ok: true }, { l: 'f', ok: false }, { l: 'i', ok: false }], exp: 'The k is silent: it sounds like "nife".' },
      },
      {
        tag: 'safe', icon: 'rocket',
        title: 'Practice Loop: Listen, Say, Compare',
        summary: 'Hear the word, say it out loud, listen to yourself, and compare. Do this with five new words a day, each used in your own sentence, so they stay in memory.',
        goal: 'Describe a daily routine of listen, say and compare that you could keep up.',
        hint: 'What do you do after you say the word, to know if it matched?',
        concept: "Pronunciation improves with a short daily loop: listen to a word, say it out loud, record or replay yourself, and compare. Do it with a few new words a day and use each in your own sentence so the word sticks.",
        analogy: "It is like learning a dance step: watch, copy, look in the mirror, adjust.",
        key_point: "Listen, say, compare, repeat daily.",
        visual_flow: [{ icon: 'ear', label: "Listen", kind: 'start' }, { icon: 'mic', label: "Say it aloud", kind: 'step' }, { icon: 'repeat', label: "Compare with the original", kind: 'step' }, { icon: 'check', label: "Use it in a sentence", kind: 'good' }],
        hints: ["Think about the dance steps. What comes after you copy the move?", "Clue: how do you know whether what you said matched what you heard?", "Walkthrough: 1) listen, 2) say it aloud, 3) record or replay yourself and compare, 4) use the word in your own sentence. Do it daily with five words."],
        explain: "A good routine is: listen to the word, say it aloud, compare your recording with the original, then use it in your own sentence. Doing this daily with a few words builds both sound and memory.",
        mode: "scenario_star",
        mini_article: {"headline": "Pronunciation is a motor skill", "paragraphs": ["Pronunciation is a **motor skill**, like a dance step: your mouth must practise it, not just your eyes.", "A good loop is: **listen**, **say it aloud**, **record or replay**, **compare**, and repeat with a few new words a day. Then use each word in a sentence of your own so it sticks."], "bullets": ["Listen, say, compare", "A few words a day", "Use each in your own sentence"]},
        situation: {"context": "You want clearer English but only have ten minutes a day. One friend suggests reading a word list silently. Another says to listen to one word, say it, and compare your recording.", "dilemma": "Which is better, and why?", "options": [{"text": "Read the list silently, five times", "ok": false, "why": "Silent reading trains your eyes, not your mouth or ears, so you never hear how your version differs from the original."}, {"text": "Listen, say it aloud, record or replay, compare, and use it in a sentence", "ok": true, "why": "That loop trains hearing and speaking and gives you feedback. Using the word in a sentence moves it into active memory."}, {"text": "Wait until you can join a course", "ok": false, "why": "Waiting costs time. Small daily practice works right now with free tools."}]},
        theory_vs_practice: {"rule_name": "Deliberate practice with feedback", "in_theory": "Skills improve with focused repetition plus feedback, called deliberate practice. Recording yourself provides the feedback signal.", "in_practice": "People say: “Listen, say, compare, repeat.”"},
        check: {"question": "Describe a daily routine of listen, say and compare that you could keep up.", "options_or_rubric": ["Listen to the word", "Say it aloud", "Compare your recording", "Use it in a sentence"], "correct_explanation": "A good routine is: listen to the word, say it aloud, compare your recording with the original, then use it in your own sentence. A few words every day builds both sound and memory.", "common_mistake_explanation": "Reading a word list silently trains your eyes, not your mouth or ears, so you never hear how your version differs. Practice needs speaking and feedback."},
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
    story_frames: [
      {
        "title": "A baby with lots to hear",
        "metaphor": "A baby listens to every conversation at the dinner table long before saying a word.",
        "svg_scene": "family",
        "caption": "Babies learn language by listening to you."
      },
      {
        "title": "Water the seed",
        "metaphor": "Each time you answer a coo or name what they point at, you water a seed that cannot be seen yet.",
        "svg_scene": "garden",
        "caption": "Respond and name things; words grow from that."
      },
      {
        "title": "Add a rung",
        "metaphor": "When a toddler says \"car go\", you say \"Yes, the car is going fast!\" You add one rung to their ladder.",
        "svg_scene": "idea",
        "caption": "Repeat and add a word or two. Children differ; ask your clinician if you are worried."
      }
    ],
    ai_plan: {
      "steps": [
        "Order the lesson by age (0-6, 6-12, 12-36 months) so parents can jump to their stage.",
        "Turn each stage into one action a parent can do today: talk, name, expand.",
        "Use warm, everyday comparisons instead of milestones that could worry someone.",
        "Check understanding with a question about what to do, not a test of the child.",
        "Remind parents that children differ and when to ask a professional."
      ],
      "tradeoff": "General age ranges are easy to follow but cannot tell one child's pace from a delay. I chose simple guidance plus a reminder to ask a clinician over anything that sounds like a diagnosis.",
      "pitch_30s": "Steplio gives parents one small thing to do at each age, like talking, naming and expanding, with a comparison to remember it. It is general guidance, not medical advice."
    },
        steps: [
      {
        tag: 'concept', icon: 'lightbulb',
        title: '0–6 Months: Listening, Cooing and Turn-Taking',
        summary: 'Babies learn language by listening to you. Cooing starts around 2 months. Talk during feeding, nappy changes and baths, and pause so your baby can "answer".',
        goal: 'Explain why talking to a baby who cannot talk yet still matters.',
        hint: 'What does a baby need to hear thousands of times before a first word?',
        concept: "From the first day, babies learn language by listening to you. Cooing starts around 2 months, and baby \"conversations\" are made of turns: they make a sound, you answer, then you pause. Talking during feeding, nappy changes and baths gives them the sounds they will use later.",
        analogy: "Talking to a baby is like watering a seed: nothing shows yet, but roots are growing.",
        key_point: "Talk, then pause so baby can take a turn.",
        visual_flow: [{ icon: 'baby', label: "Baby coos", kind: 'start' }, { icon: 'message', label: "You answer", kind: 'step' }, { icon: 'clock', label: "Pause for their turn", kind: 'step' }, { icon: 'check', label: "Back-and-forth grows", kind: 'good' }],
        hints: ["Re-read the seed idea. What is happening that you cannot see yet?", "Clue: a conversation needs both people to take turns. What can you do after you speak?", "Walkthrough: babies hear thousands of words and sounds before their first word. Your talk and pauses teach rhythm and turn-taking, so it matters even before they can talk."],
        explain: "Babies learn the sounds and rhythm of language by hearing you long before they speak. Talking, answering coos and pausing for their turn builds the base for later words.",
        mode: "teach_first",
        mini_article: {"headline": "Listening, cooing and taking turns", "paragraphs": ["From day one, babies learn the **sounds and rhythm** of language by listening to the people around them. Around 2 months many start **cooing**.", "A baby “conversation” is made of **turns**: your baby makes a sound, you answer, then you pause so they can take a turn. Talk during feeds, nappy changes and baths, in a warm voice.", "Nothing you say needs to be clever. Your voice and attention are what matter. Singing, reading picture books and describing what you are doing all count, and a few minutes at a time is plenty. There is no wrong way to start, and every conversation counts."], "bullets": ["Talk during daily routines", "Answer their sounds", "Pause so baby can take a turn"]},
        theory_vs_practice: {"rule_name": "Serve and return", "in_theory": "Child-development researchers call these back-and-forth exchanges “serve and return”: the baby serves with a sound or a look and the adult returns it.", "in_practice": "Parents say: “Talk, wait, answer their coo.”"},
        check: {"question": "Explain why talking to a baby who cannot talk yet still matters.", "options_or_rubric": ["Babies learn sounds by listening", "Answering their coos builds turn-taking", "Pause for their turn"], "correct_explanation": "Babies learn the sounds and rhythm of language by hearing you long before they speak. Answering their coos and pausing for their turn builds the base for later words.", "common_mistake_explanation": "Many people think there is no point talking until a baby answers back. Learning starts earlier than speaking, and every answered coo is practice at conversation."},
        keywords: ['talk', 'listen', 'respond', 'pause', 'sing', 'daily'],
        drill: { q: 'What is the best thing to do when a 3-month-old coos at you?', opts: [{ l: 'Coo back and pause for their turn', ok: true }, { l: 'Ignore it until they use words', ok: false }], exp: 'Back-and-forth "conversations" are the foundation for speech.' },
      },
      {
        tag: 'trick', icon: 'magnifier',
        title: '6–12 Months: Babbling and Pointing',
        summary: 'Around 6 to 9 months, babies babble ("ba-ba", "ma-ma") and by 12 months many respond to their name and wave or point. Name what they look at: "That is a dog!"',
        goal: 'Say how you would respond to babbling and pointing to build vocabulary.',
        hint: 'When your baby points at something, what words can you add?',
        concept: "Around 6 to 9 months babies babble (\"ba-ba\", \"ma-ma\"), and by about 12 months many respond to their name, wave or point. When your baby points, say the name of the thing: \"Yes, a dog!\" This connects the word to the object.",
        analogy: "Naming what a baby points at is like putting labels on boxes: soon they know what is inside each one.",
        key_point: "Follow their point and name it.",
        visual_flow: [{ icon: 'baby', label: "Baby points", kind: 'start' }, { icon: 'message', label: "You name it", kind: 'step' }, { icon: 'ear', label: "Baby hears the label", kind: 'step' }, { icon: 'check', label: "Word meets object", kind: 'good' }],
        hints: ["Think about labels on boxes. What does a label do?", "Clue: your baby is showing you what interests them. What can you add in words?", "Walkthrough: baby points at a cup, you say \"Cup! You want the cup?\", and they hear the word while looking at the object, which connects the two."],
        explain: "When your baby points or babbles, respond by naming the object and adding a short phrase. Hearing the word while looking at the thing is how words get connected to meaning.",
        mode: "scenario_star",
        mini_article: {"headline": "Babbling and pointing", "paragraphs": ["Around 6 to 9 months babies start **babbling** (“ba-ba”, “ma-ma”), and by about 12 months many respond to their name and **point or wave**.", "Pointing is a message: “look at this and tell me about it”. Follow their gaze and **name** what they show, adding a short phrase. Every baby develops at their own pace, so treat these ages as a guide, not a deadline."], "bullets": ["Follow their point", "Name it in a short phrase", "Ages are a guide, not a deadline"]},
        situation: {"context": "Your 9-month-old babbles “ba-ba-ba” and points at the dog across the room. You are busy cooking.", "dilemma": "How do you respond?", "options": [{"text": "Keep cooking: they cannot talk yet", "ok": false, "why": "Babies learn words by hearing them while looking at the thing. Pointing is their way of asking you to name it."}, {"text": "Look at the dog and say, “Yes! A dog! The dog says woof.”", "ok": true, "why": "You followed their interest and named it in a short phrase, so they hear the word while looking at the object."}, {"text": "Tell them to say “dog” before you answer", "ok": false, "why": "Babies are not ready to be tested, and pressure to repeat does not help. Modelling the word does."}]},
        theory_vs_practice: {"rule_name": "Joint attention", "in_theory": "Joint attention, when an adult and a child look at the same thing together, is a key building block of early vocabulary learning.", "in_practice": "Parents say: “Follow their point and name it.”"},
        check: {"question": "Say how you would respond to babbling and pointing to build vocabulary.", "options_or_rubric": ["Follow their gaze", "Name the thing", "Add a short phrase"], "correct_explanation": "Follow where your baby points, name the object and add a short phrase. Hearing the word while looking at the thing is how words connect to meaning.", "common_mistake_explanation": "Ignoring babbling, or asking the baby to say the word first, misses the point. Babies learn from hearing words in context, not from being tested."},
        keywords: ['name', 'point', 'babble', 'repeat', 'label', 'respond'],
        drill: { q: 'Your baby points at a cup. What helps most?', opts: [{ l: 'Say "Cup! You want the cup?"', ok: true }, { l: 'Hand it over silently', ok: false }], exp: 'Naming the thing they show interest in is how words connect to objects.' },
      },
      {
        tag: 'safe', icon: 'shield',
        title: '12–36 Months: First Words to Short Sentences',
        summary: 'Typically, first words arrive near 12 months, two-word phrases ("more milk") near 2 years, and short sentences by 3. Expand what they say: "Milk!" becomes "Yes, more milk please."',
        goal: 'Give one example of expanding a toddler\'s words into a fuller sentence.',
        hint: 'Repeat what your child said, then add one or two words.',
        concept: "First words usually come near 12 months, two-word phrases (\"more milk\") near 2 years and short sentences by 3. A helpful trick is expanding: repeat what your child said and add a word or two, so \"car go\" becomes \"Yes, the car is going fast!\" You are modelling, not correcting.",
        analogy: "Expanding is like adding a rung to a ladder: the child stands on what they said, and you show the next step up.",
        key_point: "Repeat and add one or two words.",
        visual_flow: [{ icon: 'baby', label: "Says \"car go\"", kind: 'start' }, { icon: 'repeat', label: "You repeat it", kind: 'step' }, { icon: 'message', label: "Add: the car is going fast", kind: 'step' }, { icon: 'check', label: "They hear a fuller sentence", kind: 'good' }],
        hints: ["Think about the ladder. Where does the child stand, and what do you add?", "Clue: you want to give more language without saying \"that is wrong\".", "Walkthrough: the child says \"milk\", you say \"Yes, more milk please\". Same idea with one or two extra words."],
        explain: "Repeat what your child said and add one or two words, for example \"Milk!\" becomes \"Yes, more milk please.\" This models fuller sentences without correcting or discouraging them.",
        mode: "teach_first",
        mini_article: {"headline": "First words to short sentences", "paragraphs": ["Typically, first words appear near **12 months**, two-word phrases like “more milk” around **2 years**, and short sentences by about **3**. Children vary a lot.", "A simple, powerful habit is **expanding**: repeat what your child said, then add a word or two. “Car go” becomes “Yes, the car is going fast!” You never need to say “that is wrong”. It works for older toddlers too: if they say “I goed park”, you say “Yes, you went to the park!”", "If you are worried about your child's speech, talk to your doctor or a speech-language therapist. Early advice helps. Children develop at different speeds, and a professional can tell you whether anything needs extra support."], "bullets": ["Repeat what they said", "Add one or two words", "Ask a professional if worried"]},
        theory_vs_practice: {"rule_name": "Expansion (recasting)", "in_theory": "In language-development research, expansion or recasting means modelling a fuller, correct version of the child's own sentence without correcting them.", "in_practice": "Parents say: “Say it back, bigger.”"},
        check: {"question": "Give one example of expanding a toddler's words into a fuller sentence.", "options_or_rubric": ["Repeat what the child said", "Add one or two words", "No correcting"], "correct_explanation": "If your child says “milk!”, you say “Yes, more milk please.” Repeating and adding a word or two shows a fuller sentence without correcting them.", "common_mistake_explanation": "Correcting (“say it properly”) or making the child repeat can discourage them. Expanding gives the same model language in a warm, pressure-free way."},
        keywords: ['expand', 'repeat', 'add', 'sentence', 'words', 'read'],
        drill: { q: 'A toddler says "car go". A good reply is:', opts: [{ l: '"Yes, the car is going fast!"', ok: true }, { l: '"No, say it properly"', ok: false }], exp: 'Expanding models correct language without making the child feel corrected.' },
      },
      {
        tag: 'flag', icon: 'siren',
        title: 'When to Ask a Professional',
        summary: 'Children develop at different speeds. Talk to your paediatrician or a speech-language therapist if there is no babbling by about 12 months, no words by about 18 months, or if your child loses skills they once had, or if you are simply worried.',
        goal: 'Name two signs that mean you should ask a professional, and what you would do.',
        hint: 'Which check would you do if your child has no babbling at all by their first birthday?',
        concept: "Children develop at different speeds, so one late word is rarely a worry. Still, check with a paediatrician or speech-language therapist if there is no babbling by about 12 months, no words by about 18 months, or if your child loses skills they once had. Hearing should be checked early too.",
        analogy: "It is like a growth chart at the clinic: single dots vary, but a line that stops rising is worth a look.",
        key_point: "No babbling by 12 months, no words by 18, or lost skills: ask a professional.",
        visual_flow: [{ icon: 'baby', label: "Watch milestones", kind: 'start' }, { icon: 'warning', label: "No babble by 12 months", kind: 'warn' }, { icon: 'doctor', label: "Book a check-up", kind: 'step' }, { icon: 'ear', label: "Include a hearing test", kind: 'good' }],
        hints: ["Think about the growth chart. What is worth a look, one dot or the trend?", "Clue: name a milestone that should have appeared by 12 or 18 months.", "Walkthrough: no babbling by 12 months, no words by 18 months, or losing words and skills are signs to ask. The step is to book a check-up that includes hearing."],
        explain: "Two signs: no babbling by about 12 months, and no words by about 18 months (or losing skills they had). You would book a check-up with a paediatrician or speech-language therapist, including a hearing check.",
        mode: "scenario_star",
        mini_article: {"headline": "Different speeds, and signs worth a check", "paragraphs": ["Children develop at **different speeds**, so one late word is rarely a worry. But some signs are worth checking early: no babbling by about **12 months**, no words by about **18 months**, or a child who **loses skills** they once had.", "Think of a growth chart: single dots vary, but a line that stops rising deserves a look. Book a check-up with a paediatrician or a speech-language therapist, and include a **hearing test**, because hearing is one of the first things to rule out.", "This is general information, not medical advice. If you are worried, you do not have to wait for a milestone."], "bullets": ["No babbling by about 12 months", "No words by about 18 months, or lost skills", "Book a check-up that includes hearing"]},
        situation: {"context": "Your child is 13 months old and has never babbled or pointed. A relative says, “Boys always talk late, just wait.”", "dilemma": "What do you do?", "options": [{"text": "Wait until they turn three", "ok": false, "why": "Waiting can delay help. No babbling by about 12 months is a sign worth checking, and early support tends to work best."}, {"text": "Book a check-up with a paediatrician or speech-language therapist, including a hearing test", "ok": true, "why": "A check-up is a calm, low-cost way to find out, and hearing is the first thing to rule out. Early advice helps whatever the answer is."}, {"text": "Buy flashcards and drill words every day", "ok": false, "why": "Drilling does not address a possible cause such as hearing, and pressure does not help a young child. A check-up comes first."}]},
        theory_vs_practice: {"rule_name": "Developmental red flags", "in_theory": "Clinicians use developmental milestones as screening guides. A missed milestone window or a lost skill is a reason for assessment, which usually includes a hearing test.", "in_practice": "Parents say: “If I am worried, I just book the check-up.”"},
        check: {"question": "Name two signs that mean you should ask a professional, and what you would do.", "options_or_rubric": ["No babbling by about 12 months", "No words by about 18 months, or lost skills", "Book a check-up including hearing"], "correct_explanation": "Two signs are no babbling by about 12 months and no words by about 18 months (or losing skills they had). You would book a check-up with a paediatrician or speech-language therapist, including a hearing check. This is general information, not medical advice.", "common_mistake_explanation": "“Wait and see” feels kind but can delay help. One late word is normal, but a missed milestone or a lost skill is worth checking early, and hearing should be ruled out first."},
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
