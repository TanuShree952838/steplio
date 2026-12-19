/* Newborn speech and language guide (0 to 36 months). */
// -----------------------------------------------------------------------
// 14. BABY & NEWBORN SPEECH GUIDE (0–36 MONTHS)
// -----------------------------------------------------------------------
const BABY_SVGS = {
  feed: `<svg viewBox="0 0 48 48" class="w-10 h-10 shrink-0"><circle cx="24" cy="24" r="22" fill="#E8F0FE"/><rect x="18" y="14" width="12" height="22" rx="4" fill="#FFF" stroke="#1A73E8" stroke-width="2"/><rect x="20" y="9" width="8" height="5" rx="2" fill="#F9AB00"/></svg>`,
  mirror: `<svg viewBox="0 0 48 48" class="w-10 h-10 shrink-0"><circle cx="24" cy="24" r="22" fill="#FEF7E0"/><ellipse cx="24" cy="23" rx="11" ry="14" fill="#FFF" stroke="#F9AB00" stroke-width="2"/><path d="M20 26 Q24 30 28 26" fill="none" stroke="#B06000" stroke-width="2" stroke-linecap="round"/></svg>`,
  bath: `<svg viewBox="0 0 48 48" class="w-10 h-10 shrink-0"><circle cx="24" cy="24" r="22" fill="#E6F4EA"/><path d="M12 27 H36 C36 33 31 37 24 37 C17 37 12 33 12 27 Z" fill="#1E8E3E"/><circle cx="20" cy="20" r="3.5" fill="#FFF" stroke="#1A73E8" stroke-width="1.5"/></svg>`,
  bed: `<svg viewBox="0 0 48 48" class="w-10 h-10 shrink-0"><circle cx="24" cy="24" r="22" fill="#F3E8FD"/><path d="M27 12 A11 11 0 1 0 36 31 A8 8 0 1 1 27 12 Z" fill="#7627BB"/></svg>`,
};
const BABY_STAGES = {
  '0_6': {
    pill: '0–6 mo (Coos & Smiles)', heading: '0–6 Months: Coos & Eye Contact', sub: 'Serve-and-return bonding',
    routines: [
      { m: 'During Feeding', icon: 'feed', say: '"Mmm, warm milk! Look at Mama—so cozy!"', baby: 'Locks onto your eyes and pauses to listen.', why: 'Sing-song parent-ese holds newborn focus 2x longer.' },
      { m: 'Mirror Play', icon: 'mirror', say: '"Hiii baby! Big smile! Ooooh—aaah!"', baby: 'Smiles back and makes soft "ooo" coos.', why: 'Watching your lips helps map mouth shapes to sounds.' },
      { m: 'Bath Time', icon: 'bath', say: '"Splash, splash! Warm water on toes!"', baby: 'Kicks happily and watches your expression.', why: 'Pairing gentle touch with words builds calm attention.' },
      { m: 'Bedtime Naming', icon: 'bed', say: '"Shhh, night-night fan, night-night moon."', baby: 'Settles breathing to your steady rhythm.', why: 'Predictable cues soothe and build listening focus.' },
    ],
    dos: ['Pause 5 seconds after speaking so baby gets a turn.', 'Hold baby 8–12 inches away so they see your mouth.', 'Echo baby’s coos back like a real chat.'],
    avoids: ['Avoid background TV/phone noise during talking time.', 'No screens needed—your face is the best teacher.'],
  },
  '6_12': {
    pill: '6–12 mo (Babbling & Gestures)', heading: '6–12 Months: Babbling & Pointing', sub: 'Sounds meet gestures',
    routines: [
      { m: 'Mealtime Chat', icon: 'feed', say: '"Ba-na-na! Yum! More banana?"', baby: 'Babbles "ba-ba" and reaches up.', why: 'High-value food words link sound to desire.' },
      { m: 'Peek-a-Boo', icon: 'mirror', say: '"Where is baby? ... PEEK-A-BOO!"', baby: 'Giggles and squeals "da-da" or "ma-ma".', why: 'Turn-taking games teach conversation rhythm.' },
      { m: 'Bath Pouring', icon: 'bath', say: '"Pour... splash! Empty cup! More?"', baby: 'Points at the cup to ask again.', why: 'Pointing is a key milestone right before first words.' },
      { m: 'Board Book Bedtime', icon: 'bed', say: '"Doggy says woof-woof! Touch doggy!"', baby: 'Pats picture and copies animal sounds.', why: 'Sound effects are easiest for 9-month-olds to imitate.' },
    ],
    dos: ['Name whatever baby points at immediately.', 'Use gestures (wave bye-bye, arms up).', 'Speak naturally in your home language(s).'],
    avoids: ['Avoid phone screens during meals.', 'Don’t ignore babbling—reply as if it is a full sentence.'],
  },
  '12_18': {
    pill: '12–18 mo (First Words)', heading: '12–18 Months: First Words', sub: 'Everyday labels',
    routines: [
      { m: 'Snack Choice', icon: 'feed', say: '"Apple or banana? You picked apple!"', baby: 'Points and tries "aa-puh".', why: 'Visible choices motivate toddlers to try words.' },
      { m: 'Mirror Body Parts', icon: 'mirror', say: '"Boop! Baby’s nose! Where are ears?"', baby: 'Touches nose and echoes short nouns.', why: 'Touch + mirror locks nouns fast.' },
      { m: 'Toy Wash', icon: 'bath', say: '"Wash ducky! Duck is wet! Bye bubbles!"', baby: 'Repeats "duck" or "bye-bye".', why: 'Action words spark early 2-word combinations.' },
      { m: 'Goodnight Toys', icon: 'bed', say: '"Night-night ball! Night-night bear!"', baby: 'Fills in the last familiar word.', why: 'Repetitive frames invite participation.' },
    ],
    dos: ['Add 1 word: baby says "Ball!", you say "Blue ball!"', 'Wait 5–7 seconds after offering a choice.', 'Celebrate sound tries like "wawa" for water.'],
    avoids: ['Avoid rapid-fire quizzing ("Say red! Say circle!").', 'Model gently instead of correcting harshly.'],
  },
  '18_36': {
    pill: '18–36 mo (2-Word Phrases)', heading: '18–36 Months: 2-Word Phrases', sub: 'Mini stories',
    routines: [
      { m: 'Kitchen Helper', icon: 'feed', say: '"Big spoon or little spoon? Stir slowly!"', baby: 'Says "big spoon!" or "more stir".', why: 'Chores teach size + action words naturally.' },
      { m: 'Silly Mistake Play', icon: 'mirror', say: '"Uh oh! Sock on ear! Where does sock go?"', baby: 'Laughs and fixes you: "No! On foot!"', why: 'Playful mistakes invite multi-word replies.' },
      { m: 'Bubble & Boat Play', icon: 'bath', say: '"Boat is floating! Oops, boat fell down!"', baby: 'Narrates "Boat fall!" or "Big pop!"', why: 'Open play sparks cause-and-effect phrases.' },
      { m: 'Day Recap', icon: 'bed', say: '"We saw a yellow bus! What did you like?"', baby: 'Shares 2–3 word memories.', why: 'Recalling real events builds storytelling.' },
    ],
    dos: ['Ask open choices ("Red cup or green cup?").', 'Expand phrases gently ("Car go" → "Fast car goes!").', 'Read 10 minutes daily, letting them turn pages.'],
    avoids: ['Skip passive rhymes videos as a speech tool.', 'Give them time to finish their own sentences.'],
  },
};
let babyKey = '0_6';

function openBabySpeechGuide() {
  hideError(); hideAllMainViews(); updateTopNav('learn');
  document.getElementById('baby-speech-view').classList.remove('hidden');
  renderBabySpeechGuide();
}

function renderBabySpeechGuide() {
  const pills = document.getElementById('baby-age-pills');
  pills.innerHTML = '';
  Object.entries(BABY_STAGES).forEach(([k, s]) => {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = s.pill;
    b.onclick = () => { babyKey = k; renderBabySpeechGuide(); };
    b.className = k === babyKey ? 'px-3.5 py-1.5 rounded-full text-xs font-semibold bg-m3-green text-white shadow-sm' : 'px-3.5 py-1.5 rounded-full text-xs font-medium bg-m3-surface border border-m3-border text-m3-muted';
    pills.appendChild(b);
  });
  const cur = BABY_STAGES[babyKey];
  document.getElementById('baby-stage-heading').textContent = cur.heading;
  document.getElementById('baby-stage-sub').textContent = cur.sub;
  const grid = document.getElementById('baby-storyboard-grid');
  grid.innerHTML = '';
  cur.routines.forEach((r, idx) => {
    const c = document.createElement('div');
    c.className = 'bg-m3-surface border border-m3-border rounded-2xl p-4 shadow-m3-sm space-y-2.5';
    c.innerHTML = `
      <div class="flex items-start justify-between gap-2">
        <div class="flex items-center gap-2.5">
          ${BABY_SVGS[r.icon] || BABY_SVGS.feed}
          <h3 class="font-display text-sm font-bold text-m3-text">${escapeHtml(r.m)}</h3>
        </div>
        <button type="button" onclick="speakText(BABY_STAGES[babyKey].routines[${idx}].say, 0.85)" class="px-2.5 py-1 rounded-full text-[11px] bg-m3-bg border border-m3-border">🔊 Hear</button>
      </div>
      <div class="p-2.5 rounded-xl bg-m3-blueSoft/60 text-xs"><strong class="text-m3-blue">Say:</strong> ${escapeHtml(r.say)}</div>
      <div class="p-2.5 rounded-xl bg-m3-amberSoft/70 text-xs"><strong class="text-m3-amberText">Baby:</strong> ${escapeHtml(r.baby)}</div>
      <p class="text-[11px] text-m3-muted"><strong class="text-m3-green">Why:</strong> ${escapeHtml(r.why)}</p>
    `;
    grid.appendChild(c);
  });
  document.getElementById('baby-do-list').innerHTML = cur.dos.map((d) => `<li>✓ ${escapeHtml(d)}</li>`).join('');
  document.getElementById('baby-avoid-list').innerHTML = cur.avoids.map((a) => `<li>• ${escapeHtml(a)}</li>`).join('');
}
