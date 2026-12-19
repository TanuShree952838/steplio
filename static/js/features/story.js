/* Story mode: a three-picture strip that tells the topic as a tiny everyday story.
   Setup (a character and a problem), turning point (the idea in action, with an arrow from cause to effect),
   moral (one line on why it matters). The pictures are drawn here from a small set of scene templates, so lessons
   (and the AI) only ever pick a scene NAME; nothing is downloaded and no markup comes from the model. */
const STORY_SCENES = {
  idea: { a: '🙂', b: '💭', c: '💡' },
  shopkeeper: { a: '🧑‍💼', b: '🧾', c: '🔒' },
  caller: { a: '🧑', b: '📞', c: '🛡️' },
  courier: { a: '🛵', b: '📦', c: '🗂️' },
  doorkey: { a: '🏠', b: '🔑', c: '🔒' },
  teacher: { a: '🧑‍🏫', b: '📚', c: '💡' },
  chef: { a: '🧑‍🍳', b: '🍲', c: '⏱️' },
  detective: { a: '🕵️', b: '🔍', c: '🧩' },
  garden: { a: '🌱', b: '💧', c: '🌳' },
  family: { a: '👨‍👩‍👧', b: '💬', c: '❤️' },
  music: { a: '🥁', b: '🎵', c: '👂' },
  robot: { a: '🤖', b: '🗃️', c: '⚙️' },
  traffic: { a: '🚦', b: '🚗', c: '✅' },
  library: { a: '🧑‍🎓', b: '📖', c: '⭐' },
  mailbox: { a: '📮', b: '✉️', c: '🔏' },
};
const STORY_ROLES = [
  { name: 'The setup', chip: 'bg-m3-amberSoft text-m3-amberText', bg: '#FEF7E0', edge: '#F9AB00' },
  { name: 'The turning point', chip: 'bg-m3-blueSoft text-m3-blue', bg: '#E8F0FE', edge: '#1A73E8' },
  { name: 'Why it matters', chip: 'bg-m3-greenSoft text-m3-green', bg: '#E6F4EA', edge: '#1E8E3E' },
];
const STORY_MODE_KEY = 'steplio_show_mode';

function storyFrames() {
  const f = state.analysis && state.analysis.story_frames;
  return Array.isArray(f) && f.length === 3 ? f : [];
}

// Learner's choice wins and is remembered. Without one: the story opens the lesson, steps after it start with the diagram.
function storyModePref() { try { const v = localStorage.getItem(STORY_MODE_KEY); return v === 'story' || v === 'diagram' ? v : null; } catch (_e) { return null; } }
function storyModeFor(idx) {
  if (!storyFrames().length) return 'diagram';
  return storyModePref() || (idx === 0 ? 'story' : 'diagram');
}
function storySetMode(mode) { if (mode !== 'story' && mode !== 'diagram') return; try { localStorage.setItem(STORY_MODE_KEY, mode); } catch (_e) { /* private mode */ } }

function storySceneSvg(sceneKey, i, label) {
  const sc = STORY_SCENES[sceneKey] || STORY_SCENES.idea;
  const role = STORY_ROLES[i];
  const circle = (cx, cy, r, fill, stroke, emoji, size, cls = '') =>
    `<g class="${cls}"><circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="3"/><text x="${cx}" y="${cy + size * 0.36}" text-anchor="middle" font-size="${size}">${emoji}</text></g>`;
  let body = '';
  if (i === 0) {          // a character, and the thing that worries them
    body = circle(92, 96, 40, '#fff', '#1A73E8', sc.a, 46, 'st-pop st-p1')
      + circle(228, 100, 30, '#fff', '#D93025', sc.b, 32, 'st-pop st-p2')
      + `<g class="st-pulse"><circle cx="252" cy="66" r="14" fill="#FEF7E0" stroke="#F9AB00" stroke-width="2.5"/><text x="252" y="72" text-anchor="middle" font-size="16">⚠️</text></g>`;
  } else if (i === 1) {   // cause, then effect
    body = circle(56, 108, 30, '#fff', '#1A73E8', sc.a, 34, 'st-pop st-p1')
      + `<path class="flow-arrow fa-1" d="M92 108 H 214" fill="none" stroke="#5F6368" stroke-width="3" stroke-dasharray="7 6" stroke-linecap="round"/><path d="m206 99 10 9-10 9" fill="none" stroke="#5F6368" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`
      + circle(160, 56, 24, '#fff', '#1E8E3E', sc.c, 26, 'st-pop st-p2')
      + `<g class="st-pop st-p3"><circle class="flow-ring" cx="262" cy="108" r="42" fill="#1E8E3E" opacity="0.18"/>`
      + circle(262, 108, 31, '#fff', '#1E8E3E', sc.b, 34) + `</g><text x="292" y="70" font-size="18">✨</text>`;
  } else {                // the moral
    body = circle(60, 112, 24, '#fff', '#DADCE0', sc.a, 26, 'st-pop st-p1')
      + circle(260, 112, 24, '#fff', '#DADCE0', sc.b, 26, 'st-pop st-p1')
      + `<g class="st-pop st-p2"><circle class="flow-ring" cx="160" cy="92" r="58" fill="#1E8E3E" opacity="0.18"/>`
      + circle(160, 92, 42, '#fff', '#1E8E3E', sc.c, 44) + `</g>`
      + `<g class="st-pop st-p3"><circle cx="204" cy="48" r="15" fill="#1E8E3E"/><path d="m197 48 5 5 9-10" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></g>`;
  }
  return `<svg viewBox="0 0 320 170" class="w-full h-auto block" role="img" aria-label="${escapeHtml(label)}"><title>${escapeHtml(label)}</title>
    <rect width="320" height="170" fill="${role.bg}"/><path d="M0 150 Q 80 140 160 150 T 320 148 V170 H0Z" fill="${role.edge}" opacity="0.12"/>${body}</svg>`;
}

function storyStripHtml(frames, still) {
  const cards = frames.map((f, i) => {
    const role = STORY_ROLES[i];
    const moral = i === 2;
    return `<figure class="story-frame sf-${i + 1} rounded-2xl border border-m3-border bg-m3-surface overflow-hidden shadow-m3-sm flex flex-col" data-story-frame="${i + 1}">
      ${storySceneSvg(f.svg_scene, i, f.metaphor)}
      <figcaption class="p-3.5 space-y-1.5 flex-1">
        <span class="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide ${role.chip}">${i + 1} · ${role.name}</span>
        ${f.title ? `<p class="font-display text-sm font-bold text-m3-text leading-snug">${escapeHtml(f.title)}</p>` : ''}
        <p class="text-[13px] text-m3-muted leading-relaxed">${escapeHtml(f.metaphor)}</p>
        ${f.caption ? (moral
          ? `<p class="mt-1 px-2.5 py-1.5 rounded-xl bg-m3-greenSoft text-m3-green text-[13px] font-bold leading-snug">${escapeHtml(f.caption)}</p>`
          : `<p class="text-[12px] font-semibold text-m3-text leading-snug">${escapeHtml(f.caption)}</p>`) : ''}
      </figcaption></figure>`;
  }).join('');
  return `<div class="grid grid-cols-1 md:grid-cols-3 gap-3 ${still ? 'still' : ''}" data-mode-pane="story">${cards}</div>`;
}
