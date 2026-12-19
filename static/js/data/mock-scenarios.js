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
      story_frames: [
        {
          "title": "A familiar voice, an urgent ask",
          "metaphor": "A shopkeeper hears his brother's voice on the phone: \"Quick, open the till and send me money!\"",
          "svg_scene": "shopkeeper",
          "caption": "Scammers copy voices and rush you."
        },
        {
          "title": "Hang up, call back",
          "metaphor": "He hangs up and rings his brother on the saved number. His brother knows nothing about it.",
          "svg_scene": "caller",
          "caption": "Checking on a number you already trust breaks the trick."
        },
        {
          "title": "Your PIN is your key",
          "metaphor": "You would never hand over your house key to receive a parcel. A PIN works the same way.",
          "svg_scene": "doorkey",
          "caption": "Receiving money never needs your PIN. Dial 1930 if it goes wrong."
        }
      ],
      ai_plan: {
        "steps": [
          "Break the scam into the order a victim meets it: hook, red flags, safe action, reporting.",
          "Pick one everyday comparison per step (a house key, a brother's voice) so each rule sticks.",
          "Write each question so the answer is a rule you reason out, not a fact to look up, and keep it hidden.",
          "Prepare three hints that climb from a nudge to a walkthrough, so nobody is stuck.",
          "End with an offline family drill so the habit leaves the screen."
        ],
        "tradeoff": "A fixed hook-to-report order is less free than a chat, but scam habits only work if they come back in sequence under pressure. I chose predictable steps with a hidden answer over open Q&A, which would be easier to write but could give the answer away.",
        "pitch_30s": "Steplio teaches one scam step at a time with an everyday comparison, then asks me to explain the rule before it shows the answer. If I am stuck I get three levels of hints, and nothing about me is stored on a server."
      },
            steps: [
        {
          tag: 'trick', icon: 'scammer',
          title: 'The Hook: Panicked Call or "Receive Money" QR',
          summary: 'Scammer clones 3s of voice or sends a UPI Collect / QR code claiming you will receive ₹5,000.',
          goal: 'Explain why hearing a familiar voice or seeing a QR code never guarantees an incoming credit.',
          hint: 'Does receiving money on UPI ever ask you to enter your PIN or scan someone else’s QR?',
          concept: "Scammers can copy a voice from just a few seconds of audio, and they can send a QR code or a UPI \"collect\" request that looks like money coming to you. Real UPI never needs your PIN to RECEIVE money. The PIN is only for sending.",
          analogy: "Your UPI PIN is like the key to your front door. Anyone who says they need your key to deliver something to you is not a delivery person.",
          key_point: "Receiving money never needs your PIN or a QR scan.",
          visual_flow: [{ icon: 'person', label: "Stranger calls", kind: 'start' }, { icon: 'qr', label: "Sends QR or request", kind: 'warn' }, { icon: 'lock', label: "Asks for your PIN", kind: 'bad' }, { icon: 'money', label: "Money leaves you", kind: 'bad' }],
          hints: ["Re-read the front-door key idea. What does a key let someone do?", "Clue: which action needs your PIN, sending money or receiving it?", "Walkthrough: the PIN approves a payment going OUT of your account. Receiving needs nothing from you. So a request to enter the PIN \"to receive\" is really you approving a payment out."],
          explain: "A familiar voice or a QR code proves nothing. Receiving money never needs your PIN or a scan, because the PIN only approves money leaving your account. If someone says you must enter it to receive, you are actually paying them.",
          mode: "teach_first",
          mini_article: {"headline": "A familiar voice or a “receive money” QR is not proof", "paragraphs": ["**Voice cloning** software can copy a voice from a few seconds of audio, such as a reel or a voicemail. So a call that sounds exactly like your son, your boss or your bank officer proves nothing on its own.", "The second trick is the **“receive money” QR code or collect request**. The scammer says you are getting a refund or a prize and sends a QR code or a UPI request. But scanning a QR or approving a request is how you *pay*. Receiving money never needs your **UPI PIN**.", "These tricks work because they use feelings, not technology: fear, hope and hurry."], "bullets": ["A voice can be copied", "A QR or “collect” request moves money out", "Your PIN is only for sending"]},
          theory_vs_practice: {"rule_name": "PIN means money goes out", "in_theory": "In payment security a PIN is an authorisation factor: it approves a debit from your account. Money coming in needs no approval from you.", "in_practice": "People just say: “If I have to enter my PIN or scan something, I am paying. Nobody needs that to give me money.”"},
          check: {"question": "Explain why hearing a familiar voice or seeing a QR code never guarantees that money is coming to you.", "options_or_rubric": ["A voice can be cloned", "Scanning or approving a request sends money out", "The PIN is only for paying"], "correct_explanation": "Voices can be cloned, and a QR scan or an approved collect request authorises a payment from you. Because receiving money never needs your PIN, any request to enter it means money is leaving.", "common_mistake_explanation": "Many people think “it sounds like my brother, so it is him” or “the QR is how the money reaches me”. Both are traps: the voice can be copied, and the QR or request is how money leaves your account."},
          keywords: ['pin', 'never', 'receive', 'clone', 'voice', 'send', 'qr', 'fake'],
          drill: { q: 'A buyer says "Enter your UPI PIN to receive ₹2,000 advance." What happens if you do?', opts: [{ l: 'Money leaves YOUR bank account', ok: true }, { l: 'Money arrives faster', ok: false }], exp: 'UPI PIN only authorizes outgoing debits.' },
        },
        {
          tag: 'flag', icon: 'siren',
          title: 'Red Flags: Urgency, Secrecy & Unverified Links',
          summary: 'Caller insists "stay on the line, don’t tell family" or sends a lookalike domain like `bank-kyc.xyz`.',
          goal: 'Name two red flags that immediately expose a fraud call or SMS.',
          hint: 'Watch for artificial panic, isolation, and domains ending in weird extensions before the first `/`.',
          concept: "Fraud calls and messages lean on feelings, not facts: panic (\"your account will be blocked\"), secrecy (\"do not tell anyone\") and links that look almost right, like bank-kyc.xyz. A real bank link ends with the bank's own name right before the first slash.",
          analogy: "A fake link is like a shop sign with one letter changed. From far away it looks right, so you have to read it slowly.",
          key_point: "Urgency + secrecy + odd link = stop.",
          visual_flow: [{ icon: 'phone', label: "Urgent call", kind: 'warn' }, { icon: 'clock', label: "Act in 10 minutes!", kind: 'warn' }, { icon: 'lock', label: "Tell nobody", kind: 'bad' }, { icon: 'shield', label: "You pause and check", kind: 'good' }],
          hints: ["Think about the feelings the scammer wants you to have. What do they not want you to get?", "Clue: what do you gain if you hang up and talk to someone you trust before acting?", "Walkthrough: pressure removes thinking time, secrecy removes other people's advice, and a strange link hides the real sender. Name two of these and you have your flags."],
          explain: "Two clear red flags are artificial urgency and demands for secrecy. A lookalike link is a third. Each one stops you from checking, which is exactly why a real bank or relative never asks for it.",
          mode: "scenario_star",
          mini_article: {"headline": "Three red flags: hurry, secrecy and unverified links", "paragraphs": ["Almost every payment scam leans on three things. **Urgency** (“your account is blocked in 10 minutes”) stops you from thinking. **Secrecy** (“do not tell anyone”) stops anyone from warning you. And an **unverified link or app** (“click to update KYC”) quietly steals your details.", "Real organisations rarely work this way. A bank may warn you about a problem, but it will not ask for your OTP or PIN, and it will not mind if you hang up and check."], "bullets": ["Rushing you", "Asking you to keep it secret", "Asking for an OTP, a PIN or an app install"]},
          situation: {"context": "A WhatsApp caller says they are “the bank's fraud team”. They know your name and say your account will be blocked in 10 minutes unless you read out the OTP they are about to send. They ask you not to tell anyone.", "dilemma": "What do you do?", "options": [{"text": "Read out the OTP quickly so the account is not blocked", "ok": false, "why": "The OTP is the key that approves a payment or login, so sharing it hands the scammer control. The 10-minute deadline is the pressure tactic, and real banks never ask for an OTP."}, {"text": "Say “I will call you back”, hang up, and call the number on my bank card", "ok": true, "why": "You removed the scammer's two weapons, speed and secrecy, and used a number you already trust. If the bank really needed you, that call will confirm it."}, {"text": "Ask the caller to prove who they are by reading out my account number", "ok": false, "why": "Scammers often already hold some of your details, so correct details prove nothing. Verification has to happen on a channel you start yourself."}]},
          theory_vs_practice: {"rule_name": "Verify out of band", "in_theory": "In security this is called out-of-band verification: confirming a request through a second, independent channel that the requester does not control.", "in_practice": "The everyday version: “Hang up and call back on the number I already have.”"},
          check: {"question": "Which warning signs would make you stop, and why?", "options_or_rubric": ["Urgency or a deadline", "Secrecy", "A request for an OTP, a PIN, a link or an app"], "correct_explanation": "Urgency, secrecy and requests for an OTP, PIN or app install are the classic red flags. Each is designed to stop you checking, so spotting one is your cue to pause and verify on your own.", "common_mistake_explanation": "A common mistake is trusting the caller because they know your name or sound official. Details can be bought or leaked, so they prove nothing. Judge what they ask you to do, not who they claim to be."},
          keywords: ['urgent', 'panic', 'secret', 'domain', 'link', 'unknown', 'hang'],
          drill: { q: 'Why do scammers demand you stay on the call and tell nobody?', opts: [{ l: 'Calling your family or bank directly breaks the lie', ok: true }, { l: 'Mobile signals drop otherwise', ok: false }], exp: 'Urgency prevents verification.' },
        },
        {
          tag: 'safe', icon: 'shield',
          title: 'Safe Action: Disconnect, Callback & Check Bank App',
          summary: 'Hang up, dial your relative’s saved number + family safe-word, and check real bank history—not screenshots.',
          goal: 'State the exact 2-step verification you run before trusting any payment or emergency call.',
          hint: 'Which app proves money arrived, and which number proves who called?',
          concept: "When something feels off, hang up and verify through channels you control: call your relative on the number already saved in your phone, and open your own bank or UPI app to see whether money really arrived. Never trust a \"Paid\" screenshot, because anyone can fake one in seconds.",
          analogy: "It is like checking a stranger's ID by calling their office on the number in the phone book, not the number on the card they handed you.",
          key_point: "Verify with your own number and your own app.",
          visual_flow: [{ icon: 'phone', label: "Hang up", kind: 'start' }, { icon: 'family', label: "Call the saved number", kind: 'step' }, { icon: 'bank', label: "Check your own app", kind: 'step' }, { icon: 'check', label: "Now decide", kind: 'good' }],
          hints: ["Which number can you trust: the one that called you, or one already saved in your phone?", "Clue: you need two checks. One proves WHO is calling, the other proves WHAT happened to the money.", "Walkthrough: 1) Hang up and call back on the saved number. 2) Open your own bank or UPI app to see the real history. Caller ID and screenshots are not proof."],
          explain: "Hang up, call the person back on the number already saved in your phone, and check your own bank or UPI app history. A caller's number and a screenshot can be faked, but your own app cannot.",
          mode: "teach_first",
          mini_article: {"headline": "Disconnect, call back, check the app", "paragraphs": ["When something feels off, the safest move is also the simplest: **disconnect**. End the call or close the chat. You lose nothing by hanging up on a real bank, because they can be reached again.", "Then **call back** on a number you trust, such as the one printed on your card or on the bank's official site, never the one the caller gave you. Finally, **check your bank app** yourself to see whether anything is really wrong.", "These three steps take about two minutes and break every script a scammer has. If the call was real, nothing is lost; if it was a scam, you have just stopped it."], "bullets": ["Disconnect first", "Call a number you already trust", "Look in your own bank app"]},
          theory_vs_practice: {"rule_name": "Start the contact yourself", "in_theory": "Trust should flow from a channel you started and can authenticate, not from one an unknown party opened. Starting it yourself removes the attacker's ability to impersonate the sender.", "in_practice": "In everyday words: “I will call you back on the number on my card.”"},
          check: {"question": "Describe the three actions you take when a caller pressures you about your account.", "options_or_rubric": ["Hang up or close the chat", "Call a number you already trust", "Check the bank app yourself"], "correct_explanation": "Hang up, call back using the number on your card or the official site, and look at your bank app. That puts you in control of the contact and tests the claim against facts you can see.", "common_mistake_explanation": "Calling back the number the caller gave you, or tapping the link they sent, feels like checking but reaches the scammer again. The trusted number has to come from you."},
          keywords: ['hang', 'saved', 'call', 'bank', 'app', 'safe', 'word', 'verify'],
          drill: { q: 'Customer shows a green "Paid" screenshot. What is the only reliable check?', opts: [{ l: 'Open your own UPI/bank app history', ok: true }, { l: 'Trust the screenshot timestamp', ok: false }], exp: 'Screenshots are trivially faked.' },
        },
        {
          tag: 'concept', icon: 'lightbulb',
          title: 'Golden Hour Rule: Dial 1930 Immediately',
          summary: 'If any debit occurs, calling cyber helpline 1930 + freezing via your bank within 1 hour helps block mule accounts.',
          goal: 'Explain why reporting within the first hour makes recovery far more likely.',
          hint: 'What can banks do to the recipient account if you call 1930 right away?',
          concept: "If money has already left, speed matters. Calling the cyber helpline 1930 and your bank within the first hour gives them the best chance to freeze the money before scammers move it onward through \"mule\" accounts.",
          analogy: "It is like a spill on the floor: wiped up in a minute it leaves no stain, but left for a day it soaks in.",
          key_point: "Report within the first hour: call 1930 and your bank.",
          visual_flow: [{ icon: 'money', label: "Money debited", kind: 'bad' }, { icon: 'phone', label: "Call 1930 and bank", kind: 'step' }, { icon: 'lock', label: "Account frozen", kind: 'good' }, { icon: 'check', label: "Better chance to recover", kind: 'good' }],
          hints: ["Re-read the spill idea. What changes as time passes?", "Clue: scammers move stolen money fast to other accounts. What can a bank do if it hears about it early?", "Walkthrough: early report, so the bank can freeze the receiving account before the money moves, so more can be recovered. Late report, so the money is already spread out."],
          explain: "Reporting in the first hour lets the bank and the cyber cell freeze the receiving account before the money is moved on. After that, it is spread over many accounts and much harder to get back.",
          mode: "scenario_star",
          mini_article: {"headline": "The golden hour: report fast", "paragraphs": ["In India the **National Cyber Crime Helpline is 1930**. A report made quickly can be passed to the bank so that money can sometimes be held before it is moved on. That is why the first hour is called the **golden hour**.", "Be kind to yourself: anyone can be fooled, and speed matters more than embarrassment. Call 1930, tell your bank to block further debits, and also file a report on **cybercrime.gov.in**. Keep screenshots, the number and the transaction ID.", "Nobody can promise the money comes back, but reporting early gives the best chance."], "bullets": ["Call 1930 first", "Tell your bank", "Keep the evidence"]},
          situation: {"context": "A few minutes ago you approved a ₹9,800 UPI collect request, then realised it was a scam. You feel embarrassed and wonder whether to wait and see if the bank notices.", "dilemma": "What is your next move?", "options": [{"text": "Wait until tomorrow in case the money comes back", "ok": false, "why": "Time matters most. The first hour is when the helpline and your bank have the best chance to flag and hold the money, and waiting lets it move on."}, {"text": "Call 1930 now, then tell my bank and file at cybercrime.gov.in", "ok": true, "why": "Reporting fast gives the best chance of holding the money. 1930 is India's national cyber-crime helpline, and your bank can block further debits."}, {"text": "Message the scammer and ask for the money back", "ok": false, "why": "The scammer will not return it and may try again. Contacting them also wastes the minutes that matter. Report to the people who can act."}]},
          theory_vs_practice: {"rule_name": "Report early: the golden hour", "in_theory": "Stolen money can be moved through several accounts within hours. Early reports let banks place holds before the trail splits, which is why response time is the biggest factor in recovery.", "in_practice": "People say: “Call 1930 first, feel embarrassed later.”"},
          check: {"question": "What do you do in the first hour after you realise you paid a scammer, and why that fast?", "options_or_rubric": ["Call 1930", "Tell your bank", "File online and keep evidence", "Speed, because money moves on"], "correct_explanation": "Call 1930, tell your bank to block further debits, and file at cybercrime.gov.in with the transaction details. Speed matters because stolen money can be moved on quickly, so early reports give banks the best chance to hold it.", "common_mistake_explanation": "Waiting, feeling embarrassed or contacting the scammer all cost minutes. Recovery is never guaranteed, but delay makes it less likely, so reporting is the very first step."},
          keywords: ['1930', 'freeze', 'bank', 'fast', 'hour', 'report', 'cyber'],
          drill: { q: 'Fastest action after an accidental fraud debit?', opts: [{ l: 'Call 1930 and alert your bank immediately', ok: true }, { l: 'Wait 48 hours to see if it reverses', ok: false }], exp: 'Immediate reporting enables lien/freeze on mule accounts.' },
        },
        {
          tag: 'safe', icon: 'shield',
          title: 'Family Drill: Set an Offline Safe-Word Today',
          summary: 'Pick one quirky phrase never shared online so parents and elders can verify real emergencies in 5 seconds.',
          goal: 'Design one rule for choosing a safe-word an AI scraper cannot guess.',
          hint: 'Why avoid pet names or birthdays visible on Instagram?',
          concept: "AI can copy a voice, so a voice alone cannot prove who is calling. A private safe-word agreed in person gives your family a 5-second test for real emergencies. Choose something that is never posted online: not a pet's name or a birthday.",
          analogy: "A safe-word is like a secret knock on the door. Only the people who were told it can use it.",
          key_point: "Agree a safe-word in person, never online.",
          visual_flow: [{ icon: 'family', label: "Family meets", kind: 'start' }, { icon: 'lock', label: "Pick a secret phrase", kind: 'step' }, { icon: 'phone', label: "Emergency call", kind: 'warn' }, { icon: 'check', label: "Ask for the word", kind: 'good' }],
          hints: ["Think about where a scammer's AI can find facts about you.", "Clue: social media shows pet names, birthdays and photos. So the word must come from somewhere else.", "Walkthrough: pick a random phrase, tell your family face to face, never type it in a chat. A good safe-word cannot be found or guessed online."],
          explain: "Pick a random or quirky phrase that is not on your social media, share it only in person, and ask for it in any emergency call. If the caller cannot say it, hang up and call back on the saved number.",
          mode: "teach_first",
          mini_article: {"headline": "A safe-word beats a cloned voice", "paragraphs": ["Because a voice can be copied, families need something a stranger cannot guess. A **safe-word** is a short word or question agreed in person and never typed or posted anywhere.", "If someone calls in a panic asking for money, ask for the safe-word. A real family member knows it at once; a cloned voice does not. Pick something unrelated to public facts such as birthdays or pet names, and agree what to do if it is forgotten: hang up and call them back.", "Practise it once with the whole family, including older relatives, who are targeted most. Change the word every few months and whenever someone new joins the family circle."], "bullets": ["Agree it in person", "Never post or message it", "If unsure: hang up and call back"]},
          theory_vs_practice: {"rule_name": "Shared secret", "in_theory": "A pre-shared secret is a basic authentication method: both sides agreed on it beforehand, so it does not depend on how someone looks or sounds.", "in_practice": "People say: “Ask them our family safe-word.”"},
          check: {"question": "How would you set up and use a family safe-word?", "options_or_rubric": ["Agree it in person", "Not guessable from social media", "Ask for it on urgent money requests", "Fallback: hang up and call back"], "correct_explanation": "Agree a word in person that nobody could guess from social media, ask for it whenever an urgent money request comes in, and if it is not given, hang up and call the person back on their own number.", "common_mistake_explanation": "Choosing a birthday, a pet name or anything posted online lets a scammer guess it, and a safe-word sent over chat is no longer secret. It only works if it stays offline and unguessable."},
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
      story_frames: [
        {
          "title": "One parcel stuck at the desk",
          "metaphor": "A busy courier sorts every parcel one by one at a single desk. Most are quick, but a few wait a very long time.",
          "svg_scene": "courier",
          "caption": "Spikes come from the slow few, not the average."
        },
        {
          "title": "Stamp every stop",
          "metaphor": "Instead of guessing, he stamps each stop with a time. The slowest stop shows up straight away.",
          "svg_scene": "detective",
          "caption": "Trace each span first, then fix the slowest."
        },
        {
          "title": "More lanes, with time limits",
          "metaphor": "He opens parallel lanes and gives each one a time limit, so the worst wait stays short.",
          "svg_scene": "traffic",
          "caption": "Measure p99, parallelise, set timeouts."
        }
      ],
      ai_plan: {
        "steps": [
          "Split a request into its spans (embed, search, tools, model) so the slow one can be named.",
          "Order the steps from measuring to fixing to guarding, the way an engineer would work.",
          "Attach a concrete trap to each step (post-filtering, serial tool calls, retry storms).",
          "Write checks that need a reason, not a keyword, and add three hints per step.",
          "Finish with a regression gate so the fix stays fixed."
        ],
        "tradeoff": "Teaching the measuring step first is slower than jumping to tricks like caching or streaming, but without a trace you can optimise the wrong stage. I picked diagnosis-first over a list of quick wins.",
        "pitch_30s": "Steplio walks me from tracing a slow request to fixing and guarding it, one step at a time. Each step has a check I answer in my own words, with hints if I am stuck."
      },
            steps: [
        {
          tag: 'concept', icon: 'magnifier',
          title: 'Decompose Trace Spans (Embed vs DB vs Tool vs LLM)',
          summary: 'Measure p50/p95/p99 per span before touching prompts or scaling replicas blindly.',
          goal: 'Explain why span-level p99 breakdown comes before prompt or infra tuning.',
          hint: 'If p50 is 900ms and p99 is 4.2s, how do you know whether Vector DB or Tool HTTP is guilty?',
          concept: "A slow request is a chain: embed the question, search the vector database, call a tool, then let the LLM write. Tracing gives each link its own timer, so you can see which one is slow instead of guessing. p99 means the slowest 1 in 100 requests, which is where users feel the pain.",
          analogy: "It is like timing each leg of a relay race. If the whole race is slow, the stopwatch per runner shows who dropped the baton.",
          key_point: "Measure each stage before you fix anything.",
          visual_flow: [{ icon: 'search', label: "Embed", kind: 'step' }, { icon: 'database', label: "Vector DB", kind: 'step' }, { icon: 'server', label: "Tool call", kind: 'step' }, { icon: 'bolt', label: "LLM answer", kind: 'step' }],
          hints: ["Re-read the relay race. What do you need besides the total time?", "Clue: p50 is fine but p99 is bad, so only some requests are slow. Which stages could vary a lot between requests?", "Walkthrough: add a span for embedding, vector search, tool HTTP and LLM generation, then compare each stage's p99. The stage whose p99 jumps is the one to investigate."],
          explain: "Add a trace span per stage (embed, vector search, tool call, LLM) and compare each stage's p99, not only the total. The stage whose p99 grows with the total is the culprit, so you fix that one instead of guessing.",
          mode: "teach_first",
          mini_article: {"headline": "Measure each stage before you fix anything", "paragraphs": ["A RAG-plus-tools agent is a **pipeline**: embed the question, search the vector store, call tools, then ask the LLM to write the answer. When users say “it is slow sometimes”, the total time hides which stage is responsible.", "The fix is a **trace** with one span per stage. Compare each stage's **p99** (the time that 99 out of 100 requests beat), not just the average. The stage whose p99 rises along with the total p99 is your culprit.", "Averages hide the slow tail that users actually feel, so spikes are found in percentiles. A trace also shows whether the time goes on waiting for the network or on real work."], "bullets": ["One span per stage", "Compare p99, not the mean", "Fix the stage that tracks the total"]},
          theory_vs_practice: {"rule_name": "Measure before you optimise", "in_theory": "This is Amdahl's-law thinking: speeding up a stage only helps in proportion to its share of the total, so first find the stage that dominates the slow tail.", "in_practice": "Engineers say: “Pull up the trace and see which span is fat.”"},
          check: {"question": "Why trace each stage and compare p99, instead of just watching total latency?", "options_or_rubric": ["Tracing splits the total into stages", "p99 shows the slow tail users feel", "Fix the stage that tracks the total"], "correct_explanation": "Tracing splits the total into stages, and p99 shows the slow tail users feel. The stage whose p99 grows with the total is the bottleneck, so you fix that one rather than guessing.", "common_mistake_explanation": "Averaging all requests, or optimising the stage you suspect (often the LLM), can miss the real cause. A healthy average can hide a slow tail, and an unmeasured guess fixes the wrong thing."},
          keywords: ['span', 'trace', 'p99', 'measure', 'isolate', 'ttft', 'bottleneck'],
          drill: { q: 'First step when p99 jumps from 900ms to 4.2s?', opts: [{ l: 'Inspect per-span p95/p99 latency breakdown', ok: true }, { l: 'Double LLM temperature', ok: false }], exp: 'Trace spans isolate the exact slow hop.' },
        },
        {
          tag: 'flag', icon: 'siren',
          title: 'Red Flag: Post-Filtering & Prompt Token Bloat',
          summary: 'High top-K without metadata pre-filters slows HNSW scans and inflates LLM Time-To-First-Token.',
          goal: 'Explain how oversized top-K and missing pre-filters hit both retrieval and TTFT.',
          hint: 'What happens when 40 unranked chunks (~18k tokens) hit the reasoner?',
          concept: "If the vector search returns many chunks and you filter them afterwards, you pay to fetch and ship text you then throw away. A bigger prompt also means more tokens for the model to read, which delays the first token. Filter inside the search, rerank, and send only the best few chunks.",
          analogy: "It is like carrying every book in the library to your desk and then picking three, instead of asking the librarian for those three.",
          key_point: "Fewer, better chunks make retrieval and generation faster.",
          visual_flow: [{ icon: 'database', label: "Search returns 40 chunks", kind: 'warn' }, { icon: 'warning', label: "18k tokens sent", kind: 'bad' }, { icon: 'clock', label: "Slow first token", kind: 'bad' }, { icon: 'check', label: "Filter early, rerank to 5", kind: 'good' }],
          hints: ["Think about the library. Where is the work wasted?", "Clue: what does the LLM have to do with every extra token you send it?", "Walkthrough: 40 unranked chunks is about 18k tokens, the model must read all of it before answering, so it is slow. Filter in the query and rerank, keep the top few, and the prompt shrinks."],
          explain: "Post-filtering retrieves and ships lots of text you later discard, and the huge prompt slows the model. Apply metadata filters in the vector query, rerank, and send only the top few chunks to cut both latency and cost.",
          mode: "scenario_star",
          mini_article: {"headline": "Fewer, better chunks", "paragraphs": ["**Post-filtering** means you fetch lots of results first and throw some away afterwards. It wastes retrieval time and can leave too few relevant chunks.", "Large prompts are slow: model latency grows with input size, and you pay for every token. **Pre-filtering** with metadata, **reranking** and sending only the top few chunks cuts both."], "bullets": ["Filter inside the query", "Rerank", "Send only the top few chunks"]},
          situation: {"context": "Your trace shows retrieval is fast but the LLM span has the worst p99. The app fetches 50 chunks, filters by customer ID in code, and sends the remaining 20 chunks to the model.", "dilemma": "What is your first change?", "options": [{"text": "Switch to a bigger, faster model", "ok": false, "why": "A bigger model may help a little, but the prompt is stuffed with chunks you barely need, and a larger model still pays for that input. Fix the input first."}, {"text": "Apply the customer filter in the vector query, rerank, and send only the top few chunks", "ok": true, "why": "Filtering in the query stops you fetching text you later discard, and fewer, better chunks shorten the prompt, so both retrieval and generation get faster and cheaper."}, {"text": "Increase the timeout so slow requests can finish", "ok": false, "why": "A longer timeout hides the symptom: users still wait, and slow requests hold resources longer. It does not reduce the work."}]},
          theory_vs_practice: {"rule_name": "Filter early, send less", "in_theory": "This is predicate pushdown: apply selective filters at the data source so less data flows through later stages, and keep the context window small to cut inference cost.", "in_practice": "Engineers say: “Filter in the query and send the top three chunks.”"},
          check: {"question": "Which two changes shorten both retrieval and generation, and why?", "options_or_rubric": ["Filter in the vector query", "Rerank and send only the top chunks", "Smaller prompt means faster generation"], "correct_explanation": "Filtering inside the vector query stops you fetching text you discard, and sending only the top reranked chunks shortens the prompt, so both retrieval and generation get faster and cheaper.", "common_mistake_explanation": "Reaching for a bigger model or a longer timeout treats the symptom. The real cost is the wasted retrieval and the bloated prompt, so reduce the input first."},
          keywords: ['filter', 'prefilter', 'token', 'top', 'k', 'ttft', 'index', 'chunk'],
          drill: { q: 'Why does post-filtering spike retrieval latency?', opts: [{ l: 'Scans huge candidate sets only to discard most results', ok: true }, { l: 'Compresses prompt tokens', ok: false }], exp: 'Pre-filtering bounds candidate traversal.' },
        },
        {
          tag: 'trick', icon: 'scammer',
          title: 'Trap: Sequential Tool Waterfalls & Retry Storms',
          summary: 'Awaiting independent tool APIs sequentially with long timeouts multiplies tail latency.',
          goal: 'State how to fix sequential tool waterfalls and unbounded retries.',
          hint: 'When the model asks for 2 independent tools in one turn, how should the orchestrator run them?',
          concept: "When the model asks for two tools that do not depend on each other, running them one after another doubles the wait. Run independent calls in parallel. Also give each tool a timeout and a small retry budget: unlimited retries can pile up and make a slow tool even slower for everyone.",
          analogy: "It is like boiling two pots of water one after the other when you have two burners.",
          key_point: "Parallelise independent calls; cap retries.",
          visual_flow: [{ icon: 'bolt', label: "Model asks 2 tools", kind: 'start' }, { icon: 'server', label: "One after another (slow)", kind: 'bad' }, { icon: 'server', label: "Together (fast)", kind: 'good' }, { icon: 'clock', label: "Timeout and retry cap", kind: 'step' }],
          hints: ["Think about the burners. What limits you if you use only one?", "Clue: does tool B need the answer from tool A? If not, why wait?", "Walkthrough: independent calls, so start both at once and wait for both. Add a timeout and one or two retries at most, so a failing tool cannot create a retry storm."],
          explain: "Independent tool calls should be started together so the total time is the slowest one, not the sum. Add per-tool timeouts and a small retry budget so one failing tool cannot snowball into a retry storm.",
          mode: "teach_first",
          mini_article: {"headline": "Parallelise independent calls; cap the retries", "paragraphs": ["When an agent needs the weather, stock and a price, many frameworks call them **one after another**. If each takes 400 ms you pay 1.2 s, even though none depends on the others.", "Start independent calls **in parallel**, so the total is the slowest call, not the sum. Then add a **timeout per tool** and a small **retry budget**. Without limits, one failing tool is retried by every request at once, a **retry storm** that makes the failure worse.", "A good rule of thumb: if two calls do not need each other's output, they should not wait for each other. Keep each timeout shorter than the user's patience, so a slow tool is cut off before it ruins the whole answer."], "bullets": ["Fan out independent calls", "Timeout per tool", "Small retry budget"]},
          theory_vs_practice: {"rule_name": "Parallelise independent work; bound the retries", "in_theory": "Sequential calls cost the sum of their latencies; parallel calls cost the maximum. Bounded retries with backoff keep failures from amplifying.", "in_practice": "Engineers say: “Fan out, set a timeout, retry once.”"},
          check: {"question": "How do you cut the total time of three independent tool calls and stop one failing tool taking everything down?", "options_or_rubric": ["Run them in parallel", "Per-tool timeouts", "A small retry budget"], "correct_explanation": "Run the independent calls together so the total is the slowest one, then give each tool a timeout and a small retry budget so one failure cannot snowball into a retry storm.", "common_mistake_explanation": "Retrying harder when a tool fails feels safe, but when every request retries at once it overloads the tool further. Limit retries and fail fast instead."},
          keywords: ['parallel', 'concurrent', 'async', 'timeout', 'retry', 'circuit'],
          drill: { q: 'Best execution for 2 independent tool calls?', opts: [{ l: 'Concurrent dispatch with strict per-tool timeouts', ok: true }, { l: 'Sequential with 5 retries each', ok: false }], exp: 'Parallelism cuts multiplicative wait.' },
        },
        {
          tag: 'safe', icon: 'shield',
          title: 'Safe Action: Stream Synthesis Tokens (SSE)',
          summary: 'Stream progress events during tool execution and stream final tokens immediately to slash perceived latency.',
          goal: 'Explain how SSE token streaming changes user-perceived latency.',
          hint: 'Compare waiting 3s for full JSON vs seeing the first token in 400ms.',
          concept: "Users judge speed by when the first words appear. Streaming sends tokens as they are generated (for example over SSE), so the answer starts within a second even if the full answer takes ten. The total time barely changes, but it feels much faster.",
          analogy: "It is like a restaurant bringing bread to the table while the main course cooks.",
          key_point: "Stream so users see progress early.",
          visual_flow: [{ icon: 'bolt', label: "LLM starts", kind: 'start' }, { icon: 'message', label: "First words in 1s", kind: 'good' }, { icon: 'message', label: "More words stream in", kind: 'step' }, { icon: 'check', label: "Full answer done", kind: 'good' }],
          hints: ["Think about the restaurant. What makes the wait feel shorter?", "Clue: compare time to first token and time to the last token. Which one does the user notice first?", "Walkthrough: without streaming the user waits for every token; with streaming they see the first tokens right away. Perceived latency drops even though total generation time is similar."],
          explain: "Streaming shows the first tokens almost immediately, so the wait feels much shorter even though total generation time is about the same. It improves perceived latency, not the model's real speed.",
          mode: "scenario_star",
          mini_article: {"headline": "Perceived latency versus real latency", "paragraphs": ["Latency has two faces: how long the whole answer takes, and how long until the user **sees something**. Streaming improves the second.", "With **Server-Sent Events (SSE)** the server sends each chunk of tokens as soon as it is ready. The first words appear in a fraction of a second, and the rest follow while the user reads.", "It does not make the model faster, and tool calls still have to finish before synthesis begins."], "bullets": ["Stream tokens as they are generated", "Improves perceived latency", "Does not speed up the model"]},
          situation: {"context": "Your team cut p99 from 9 s to 6 s, but users still say the answer “feels frozen” for several seconds before any text appears. Generation itself cannot get much faster.", "dilemma": "Which change helps most with how long it feels?", "options": [{"text": "Show a spinner and keep waiting for the full answer", "ok": false, "why": "A spinner shows no progress, and the wait is the same. Users still see nothing until the very end."}, {"text": "Stream the answer tokens as they are generated (SSE)", "ok": true, "why": "Streaming shows the first words almost immediately, so the wait feels much shorter even though total generation time is about the same."}, {"text": "Cache every answer forever", "ok": false, "why": "Caching helps repeated questions only, and stale answers can be wrong. It does nothing for a new question's wait."}]},
          theory_vs_practice: {"rule_name": "Time to first token", "in_theory": "Perceived latency is dominated by time to first token (TTFT). Streaming over SSE, a one-way HTTP stream, lowers TTFT without changing total generation time.", "in_practice": "Engineers say: “Stream it so people see words right away.”"},
          check: {"question": "Why does streaming make the app feel faster even though generation takes the same time?", "options_or_rubric": ["First words appear almost at once", "Users read while the rest arrives", "Real speed is unchanged"], "correct_explanation": "Streaming shows the first tokens almost immediately, so the wait feels much shorter, although total generation time is about the same. It improves perceived latency, not the model's real speed.", "common_mistake_explanation": "People often assume streaming speeds up the model. It does not: it changes when the user sees output, which is why it helps the feeling of waiting but not the p99 of the full answer."},
          keywords: ['stream', 'sse', 'ttft', 'perceived', 'first token', 'progress'],
          drill: { q: 'What improves immediately with token streaming?', opts: [{ l: 'Time-To-First-Token and perceived speed', ok: true }, { l: 'Vector cosine similarity', ok: false }], exp: 'Users see output as it generates.' },
        },
        {
          tag: 'concept', icon: 'rocket',
          title: 'Regression Gate: Synthetic p99 Canary Budget',
          summary: 'Add trace-span assertions to CI/canary so prompt growth never silently regresses p99.',
          goal: 'Name one quantitative gate you put on a 5% canary rollout.',
          hint: 'Which metric triggers automatic rollback?',
          concept: "Once you fix p99, protect the win. Run a synthetic load test (a canary) on every release and fail the build if p99 goes over an agreed budget. That way a slow change is caught before users see it.",
          analogy: "It is like a smoke alarm: you hope it never rings, but it is cheap compared with a fire.",
          key_point: "Turn the p99 target into an automatic check.",
          visual_flow: [{ icon: 'server', label: "New release", kind: 'start' }, { icon: 'clock', label: "Synthetic p99 test", kind: 'step' }, { icon: 'warning', label: "Over budget?", kind: 'warn' }, { icon: 'shield', label: "Block or roll back", kind: 'good' }],
          hints: ["Think about the smoke alarm. When does it need to be checked?", "Clue: what number do you compare the test result against?", "Walkthrough: pick a p99 budget, run a fixed synthetic workload on each release, and fail the pipeline if p99 is above the budget."],
          explain: "Set a p99 latency budget, run a fixed synthetic workload on every release, and fail or roll back when p99 exceeds the budget. This catches regressions before real users do.",
          mode: "teach_first",
          mini_article: {"headline": "Make the fix stay fixed", "paragraphs": ["A fix is only done when it **stays fixed**. Set a **p99 budget** (for example 4 s) and run a fixed **synthetic workload** against every release.", "If p99 goes over the budget, the release fails or rolls back automatically. This **canary** catches regressions before real users do, and the fixed workload makes runs comparable from one release to the next.", "Make the workload look like real traffic: a mix of short and long questions, with and without tool calls. Run it enough times to get a stable p99, because a handful of samples can mislead. Keep the budget in the repository so that changing it needs a review."], "bullets": ["Set a p99 budget", "Run a fixed synthetic workload", "Fail or roll back on a breach"]},
          theory_vs_practice: {"rule_name": "Performance budget in CI", "in_theory": "This is a service-level objective turned into an automated gate: measure a percentile on a repeatable load and fail the release when it breaches the budget.", "in_practice": "Engineers say: “The canary failed p99, so we rolled back.”"},
          check: {"question": "How would you stop a latency regression reaching users?", "options_or_rubric": ["A p99 budget", "A fixed synthetic workload every release", "Automatic fail or rollback"], "correct_explanation": "Define a p99 budget, run a fixed synthetic workload on every release, and fail or roll back automatically when p99 exceeds the budget. That catches regressions before real users feel them.", "common_mistake_explanation": "Checking latency by hand after a release, or on random traffic, is slow and not comparable. Without a fixed workload and a hard budget, regressions slip through unnoticed."},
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
      story_frames: [
        {
          "title": "Know where you start",
          "metaphor": "A cook reads the whole recipe before touching a pan, so the goal and the starting point are clear.",
          "svg_scene": "chef",
          "caption": "Name the starting state and the goal."
        },
        {
          "title": "Follow the mechanism",
          "metaphor": "A detective follows the clues one at a time instead of guessing, until the cause is clear.",
          "svg_scene": "detective",
          "caption": "Trace how it works, step by step."
        },
        {
          "title": "Keep the rule",
          "metaphor": "The learner writes the rule on a card to reuse next time.",
          "svg_scene": "library",
          "caption": "A rule you can say in one sentence is a rule you can reuse."
        }
      ],
      ai_plan: {
        "steps": [
          "Frame the starting state and the goal of your topic.",
          "Find the main trap or constraint that causes mistakes.",
          "Trace the core mechanism in order.",
          "Design a check you answer in your own words, with the answer hidden.",
          "Turn what you learned into one reusable rule."
        ],
        "tradeoff": "A general five-step shape works for any topic but is less specific than a lesson written by an expert for one subject. This offline sample uses the general shape so it always works.",
        "pitch_30s": "Steplio breaks a topic into a few ordered steps, teaches each with a comparison, and then asks me to explain it. Hints come in three levels, so I can always move forward."
      },
      steps: [
        {
          tag: 'concept', icon: 'lightbulb',
          title: 'Frame the Starting State & Goal',
          summary: `Clarify what "${clean}" begins with and what success looks like.`,
          goal: `Explain in plain words what problem "${clean}" is solving.`,
          hint: 'Name the input condition and the desired outcome before jumping to answers.',
          concept: `Before you solve anything, say where you start and where you want to end up. Write the starting facts, the limits you must respect, and what a good result looks like for "${clean}". Most wrong answers come from solving a slightly different problem.`,
          analogy: 'It is like typing the destination into a map app before you start driving.',
          key_point: 'Name the start, the limits and the goal first.',
          visual_flow: [{ icon: 'bulb', label: 'Start state', kind: 'start' }, { icon: 'flag', label: 'Limits', kind: 'step' }, { icon: 'check', label: 'Goal', kind: 'good' }],
          hints: [`Think about the map app. What does it need before it can help you?`, `Clue: there are three things to name: where you start, what limits you, and what success looks like.`, `Walkthrough: write one line each for the input, the constraint and the desired outcome of "${clean}", then check that they fit together.`],
          explain: `Say what "${clean}" starts with, what limits apply, and what a good result looks like. Naming all three stops you from solving the wrong problem.`,
          mode: "teach_first",
          mini_article: {"headline": "Name the start, the limits and the goal", "paragraphs": ["Before solving anything, say three things out loud: where you **start**, which **limits** apply (time, rules, tools) and what a **good result** looks like.", "It takes a minute, but it stops you from solving the wrong problem. Most wasted effort comes from an unclear goal, not from hard work.", "Write each as one line so you can check your work against them later.", "For example, “write a one-page summary by Friday using only the notes I already have” names a limit (one page, Friday, my notes) and a goal (a summary) in one line, so you know when you are done."], "bullets": ["Starting state", "Limits", "What done looks like"]},
          theory_vs_practice: {"rule_name": "Define the problem first", "in_theory": "In problem solving this is called problem framing: stating the initial state, the constraints and the goal (the success criteria) before choosing a method.", "in_practice": "People say: “What are we starting with, what limits us, and what does done look like?”"},
          check: {"question": "Name the starting state, the main limits and the goal for your topic, and say why writing them first helps.", "options_or_rubric": ["Starting state", "Limits", "Goal", "Avoids solving the wrong problem"], "correct_explanation": "Saying the starting state, the limits and the goal up front keeps you aiming at the right target, so you do not solve the wrong problem.", "common_mistake_explanation": "Jumping straight into solving feels faster, but without a clear goal and limits you often work hard on the wrong thing and have to redo it."},
          keywords: [],
          drill: { q: 'What makes a problem framing clear?', opts: [{ l: 'Naming starting state, constraint, and success goal', ok: true }, { l: 'Guessing the final answer first', ok: false }], exp: 'Clear constraints prevent solving the wrong problem.' },
        },
        {
          tag: 'flag', icon: 'siren',
          title: 'Spot the Primary Trap or Constraint',
          summary: 'Expose the most common mistake, bottleneck, or misleading assumption.',
          goal: 'Identify the main trap or constraint that breaks naive attempts here.',
          hint: 'Ask: where do beginners usually slip up on this step?',
          concept: 'Every topic has a spot where beginners slip: a hidden limit, a misleading assumption or a common shortcut that fails. Finding it early saves you from redoing work later. Ask: what would a careless first attempt get wrong?',
          analogy: 'It is like checking a road for potholes before you ride a bike down it.',
          key_point: 'Find the likely mistake before you make it.',
          visual_flow: [{ icon: 'person', label: 'Careless attempt', kind: 'start' }, { icon: 'warning', label: 'Hidden trap', kind: 'warn' }, { icon: 'search', label: 'Spot it early', kind: 'step' }, { icon: 'shield', label: 'Avoid the mistake', kind: 'good' }],
          hints: ['Think about the potholes. When is the best time to find them?', 'Clue: where do beginners usually slip on this topic?', 'Walkthrough: imagine a quick, careless attempt, then ask what would break. That weak point is the trap or constraint.'],
          explain: 'Name the most common mistake or the hidden limit and say why it breaks a quick attempt. Spotting it before you start prevents rework.',
          mode: "scenario_star",
          mini_article: {"headline": "Spot the trap before you step in it", "paragraphs": ["Every topic has a **common trap**: a mistake beginners often make, or a hidden limit that breaks the quick approach.", "Naming it first is cheaper than finding it halfway through. Ask: what is the most common way this goes wrong, and which limit might I be ignoring?"], "bullets": ["Common mistake", "Hidden limit", "Ask before you start"]},
          situation: {"context": "You start a task by jumping on the first idea that comes to mind. Halfway through you hit a limit you did not know about and have to start again.", "dilemma": "What would have saved the most time?", "options": [{"text": "Working faster", "ok": false, "why": "Speed does not fix a wrong direction. It just gets you to the wrong place sooner."}, {"text": "Naming the likely trap or limit before starting", "ok": true, "why": "Spotting the common mistake or hidden limit first lets you plan around it, which prevents rework."}, {"text": "Handing the task to someone else", "ok": false, "why": "Handing it off without understanding the limit just moves the problem to someone else."}]},
          theory_vs_practice: {"rule_name": "Pre-mortem", "in_theory": "A pre-mortem imagines the plan has already failed and asks why, to expose risks early.", "in_practice": "People say: “What is the most likely way this goes wrong?”"},
          check: {"question": "Name the most common mistake or hidden limit for your topic and say why it breaks a quick attempt.", "options_or_rubric": ["The likely mistake or limit", "Why it breaks the quick approach", "How to avoid it"], "correct_explanation": "Naming the most likely mistake or hidden limit before you start lets you plan around it, which prevents rework.", "common_mistake_explanation": "Assuming the quick approach will just work is the usual trap. Working faster does not fix a wrong direction; it only reaches the wrong place sooner."},
          keywords: [],
          drill: { q: 'Why spot traps before executing?', opts: [{ l: 'It exposes hidden failure modes early', ok: true }, { l: 'It skips the need to verify', ok: false }], exp: 'Early trap detection prevents rework.' },
        },
        {
          tag: 'trick', icon: 'magnifier',
          title: 'Trace the Core Mechanism',
          summary: 'Connect cause and effect step-by-step instead of memorizing surface rules.',
          goal: 'Explain *why* the previous constraint leads to the core mechanism.',
          hint: 'Use "because" to link Step 2 to Step 3.',
          concept: 'Understanding means knowing WHY one thing leads to the next, not only memorising the rule. Link the trap from the last step to what actually happens, using the word "because". If you can explain the because, you can handle a new variation.',
          analogy: 'It is like following dominoes: you do not just see that the last one falls, you see which one pushed it.',
          key_point: 'Explain the because, not only the what.',
          visual_flow: [{ icon: 'flag', label: 'Trap', kind: 'start' }, { icon: 'bolt', label: 'Cause', kind: 'step' }, { icon: 'repeat', label: 'Effect', kind: 'step' }, { icon: 'bulb', label: 'Because...', kind: 'good' }],
          hints: ['Think about dominoes. What pushes what?', 'Clue: use the word "because" to connect the trap in the last step to its effect.', 'Walkthrough: say it as "X happens, because Y, which leads to Z". Fill in X, Y and Z from the previous step.'],
          explain: 'Connect the trap to its effect with a clear "because": what happens, why it happens, and what it leads to. That chain is the core mechanism.',
          mode: "teach_first",
          mini_article: {"headline": "Trace the core mechanism", "paragraphs": ["Understanding means being able to say **because**. Do not stop at “what happens”: trace the chain of what happens, why it happens and what it leads to.", "If you can explain every link in plain words, you understand the mechanism. If one link is fuzzy, that is where to look next.", "Try it out loud: say “this happens because…” for every link. Gaps in your chain are easy to hear, and they point to exactly what you still need to learn before you can trust your explanation. A chain with no gaps is also much easier to remember and to teach to someone else."], "bullets": ["What happens", "Why it happens", "What it leads to"]},
          theory_vs_practice: {"rule_name": "Cause-and-effect chain", "in_theory": "A mechanistic explanation describes the causal steps from conditions to outcome, rather than only noting that two things go together.", "in_practice": "People say: “It happens because… which causes…”"},
          check: {"question": "Explain the mechanism behind your topic with a clear “because”.", "options_or_rubric": ["What happens", "Why it happens", "What it leads to"], "correct_explanation": "A good explanation links the trap to its effect step by step: what happens, why it happens and what it leads to. That chain is the core mechanism.", "common_mistake_explanation": "Describing only what happens, with no “because”, sounds right but cannot be checked or reused. Add the cause for each link."},
          keywords: [],
          drill: { q: 'What proves real understanding?', opts: [{ l: 'Explaining the causal "because" between steps', ok: true }, { l: 'Repeating the title word-for-word', ok: false }], exp: 'Causal reasoning transfers to new problems.' },
        },
        {
          tag: 'safe', icon: 'shield',
          title: 'Run Final Verification Check',
          summary: 'Apply one concrete sanity check against edge cases before trusting the result.',
          goal: 'State one quick test you run to verify your answer.',
          hint: 'How can you double-check this in 10 seconds?',
          concept: 'Before you trust a result, run one concrete check. Try an edge case, compare with a trusted source or test a tiny example by hand. A check that takes ten seconds can catch an error that costs an hour later.',
          analogy: 'It is like tasting the soup before you serve it.',
          key_point: 'One quick concrete check beats a confident guess.',
          visual_flow: [{ icon: 'bulb', label: 'Your answer', kind: 'start' }, { icon: 'search', label: 'Try one edge case', kind: 'step' }, { icon: 'check', label: 'It holds', kind: 'good' }],
          hints: ['Think about tasting the soup. When do you do it?', 'Clue: pick one boundary case or one trusted source to compare with.', 'Walkthrough: choose a tiny example where you already know the right answer, run your method on it, and see whether it matches.'],
          explain: 'State one quick test, such as an edge case, a tiny example you can check by hand or a trusted source. If your answer survives it, you can trust it more.',
          mode: "teach_first",
          mini_article: {"headline": "One quick check beats a confident guess", "paragraphs": ["Confidence is not proof. Before you trust your answer, run **one quick, concrete test**: an edge case, a tiny example you can check by hand, or a trusted source.", "If your answer survives the test, trust it more. If not, you found the gap cheaply.", "The best checks are small: a number you can recompute, an example with an obvious answer, or a quick search in a reliable source. Choosing the check before you finish also keeps you honest, because you cannot bend it to fit your answer. If the test fails, that is useful news, not a setback. It tells you exactly where to look next."], "bullets": ["Pick one concrete test", "Run it", "Trust it only if it passes"]},
          theory_vs_practice: {"rule_name": "Verify before you trust", "in_theory": "Verification tests a claim against an independent check, such as a test case or a source, rather than re-reading your own reasoning.", "in_practice": "People say: “Let me sanity-check that with a quick example.”"},
          check: {"question": "State one quick test you could run to check your answer.", "options_or_rubric": ["An edge case", "A small example by hand", "A trusted source"], "correct_explanation": "A quick test such as an edge case, a tiny worked example or a trusted source checks your answer independently. If it survives, you can trust it more.", "common_mistake_explanation": "Re-reading your own reasoning feels like checking, but it repeats the same mistakes. An independent test is what catches them."},
          keywords: [],
          drill: { q: 'Best verification habit?', opts: [{ l: 'Check one concrete boundary case or source', ok: true }, { l: 'Skip checking if it looks neat', ok: false }], exp: 'Boundary checks catch subtle errors.' },
        },
        {
          tag: 'concept', icon: 'rocket',
          title: 'Generalize the Reusable Rule',
          summary: 'Turn this specific example into a repeatable rule you can apply tomorrow.',
          goal: 'Summarize how you would apply this pattern to a harder variation.',
          hint: 'Strip away specific numbers—what principle stays true?',
          concept: 'Finish by turning this example into a rule you can reuse. Remove the specific numbers and names and ask what stays true. A rule you can state in one sentence will help you with a harder version tomorrow.',
          analogy: 'It is like learning a recipe, not just cooking one meal: next time you can change the ingredients.',
          key_point: 'Keep the principle, drop the specifics.',
          visual_flow: [{ icon: 'book', label: 'This example', kind: 'start' }, { icon: 'search', label: 'Remove specifics', kind: 'step' }, { icon: 'bulb', label: 'The rule', kind: 'good' }, { icon: 'repeat', label: 'Use it again', kind: 'good' }],
          hints: ['Think about a recipe. What stays the same when the ingredients change?', 'Clue: take out the exact numbers and names. What is left?', 'Walkthrough: write the rule as "When ..., do ...", then picture applying it to a harder case.'],
          explain: 'Say the principle without the specific numbers, for example "When X, do Y because Z", and describe how it would apply to a harder case.',
          mode: "teach_first",
          mini_article: {"headline": "Keep the principle, drop the specifics", "paragraphs": ["The last step turns one solved problem into a **rule** you can reuse. Remove the specific numbers and names and keep the principle: “When X, do Y because Z.”", "Then test the rule on a harder case in your head. If it still works, you have learned something that transfers.", "A good rule is short enough to remember and specific enough to act on. If you cannot say it in one sentence, keep simplifying until you can; that effort is where the real understanding comes from. Writing it down turns a one-off success into a habit you can repeat. Share it with someone and see whether they can use it too."], "bullets": ["Drop the specifics", "Write it as “When X, do Y because Z”", "Test it on a harder case"]},
          theory_vs_practice: {"rule_name": "Abstraction and transfer", "in_theory": "Abstraction removes incidental detail so a principle applies to new cases. This is what lets learning transfer.", "in_practice": "People say: “The rule is: when X, do Y.”"},
          check: {"question": "Write the reusable rule for your topic in the form “When X, do Y because Z”.", "options_or_rubric": ["X is the situation", "Y is the action", "Z is the reason"], "correct_explanation": "A reusable rule names the situation, the action and the reason without the specific details, so you can apply it to a harder case.", "common_mistake_explanation": "Keeping the exact numbers and names ties the lesson to one example. Strip them out so the rule works elsewhere."},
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
    story_frames: base.story_frames,
    ai_plan: base.ai_plan,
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

  const rubric = ((step && step.check && step.check.options_or_rubric) || []).map((o) => (typeof o === 'string' ? o : o.text)).filter(Boolean);
  const rule = step && step.theory_vs_practice && step.theory_vs_practice.rule_name;
  if (weak || (!hasKw && attempt.length < 24)) {
    const missing = rubric.length ? `It does not yet cover: ${rubric.slice(0, 2).join('; ')}.` : 'It does not yet cover the key idea of this step.';
    return {
      passed: false,
      needs_micro_drill: fails + 1 >= 2,
      feedback: `${missing} ${step && step.key_point ? `The right way to think about it: ${step.key_point}` : 'Tie your reasoning directly to the rule in this step.'}${fails + 1 >= 2 ? ' Try the 30-second check below, then retry.' : ''}`,
    };
  }
  return { passed: true, needs_micro_drill: false, feedback: `Yes: you captured the key idea${step && step.key_point ? ` (“${step.key_point}”)` : ''}${rule ? `, which is the rule “${rule}” at work` : ''}.` };
}

function buildMockTeachBack(payload) {
  const r = (payload.response || '').trim();
  if (r.length < 15) {
    return { mastered: false, score: 2, feedback: 'Too short—state the rule and safe action in one complete sentence.' };
  }
  const kws = state.analysis?.teach_back_keywords || [];
  const hits = kws.filter((k) => r.toLowerCase().includes(k)).length;
  const score = kws.length === 0 ? 5 : hits >= 2 ? 5 : 4;
  return { mastered: true, score, feedback: 'Clear synthesis! Check the Misconception Radar in the Overview tab.' };
}
