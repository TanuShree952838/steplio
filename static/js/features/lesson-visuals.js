/* Inline SVG pictures for the lesson stage: the animated step flow, the success burst and the trophy.
   Everything is drawn from data the server already cleaned, and all text goes in through textContent-safe
   escaping. No images, no external files. Motion is CSS (see app.css) and switches off for reduced-motion users. */
const FLOW_EMOJI = {
  person: '🧑', phone: '📞', bank: '🏦', warning: '⚠️', shield: '🛡️', check: '✅', bulb: '💡', search: '🔍', lock: '🔒', clock: '⏱️',
  money: '💸', message: '💬', qr: '📱', family: '👨‍👩‍👧', server: '🖥️', database: '🗄️', bolt: '⚡', book: '📘', mic: '🎤', baby: '👶',
  ear: '👂', repeat: '🔁', doctor: '🩺', flag: '🚩', cross: '❌',
};
const FLOW_KIND = {
  start: { fill: '#E8F0FE', stroke: '#1A73E8' },
  step: { fill: '#F3E8FD', stroke: '#9334E6' },
  warn: { fill: '#FEF7E0', stroke: '#F9AB00' },
  bad: { fill: '#FCE8E6', stroke: '#D93025' },
  good: { fill: '#E6F4EA', stroke: '#1E8E3E' },
};

function _wrapLabel(text, max) {
  const words = String(text || '').split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = '';
  words.forEach((w) => {
    if ((cur + ' ' + w).trim().length > max && cur) { lines.push(cur); cur = w; } else { cur = (cur + ' ' + w).trim(); }
  });
  if (cur) lines.push(cur);
  return lines.slice(0, 2);
}

function _flowNodeSvg(n, i, cx, cy, labelAt) {
  const k = FLOW_KIND[n.kind] || FLOW_KIND.step;
  const emoji = FLOW_EMOJI[n.icon] || FLOW_EMOJI.bulb;
  const ring = n.kind === 'good' ? `<circle class="flow-ring" cx="${cx}" cy="${cy}" r="36" fill="${k.stroke}" opacity="0.2"/>` : '';
  const lines = _wrapLabel(n.label, labelAt.max);
  const tspans = lines.map((l, j) => `<tspan x="${labelAt.x(cx)}" dy="${j === 0 ? 0 : 17}">${escapeHtml(l)}</tspan>`).join('');
  return `<g class="flow-node fd-${i + 1}">${ring}
    <circle cx="${cx}" cy="${cy}" r="31" fill="${k.fill}" stroke="${k.stroke}" stroke-width="3"/>
    <text x="${cx}" y="${cy + 10}" text-anchor="middle" font-size="28">${emoji}</text>
    <text x="${labelAt.x(cx)}" y="${labelAt.y(cy)}" text-anchor="${labelAt.anchor}" font-size="14" font-weight="600" fill="#202124">${tspans}</text></g>`;
}

/* Two layouts in one: a horizontal strip for wide screens and a vertical list for phones. */
function buildFlowSvg(flow) {
  const nodes = (Array.isArray(flow) ? flow : []).slice(0, 4);
  if (nodes.length < 2) return '';
  const n = nodes.length;
  const desc = 'Picture: ' + nodes.map((x) => x.label).join(', then ');

  const W = 640, H = 150, span = 480;
  const xs = nodes.map((_, i) => 80 + (n === 1 ? 0 : (i * span) / (n - 1)));
  const hLabel = { max: 16, anchor: 'middle', x: (cx) => cx, y: (cy) => cy + 58 };
  let h = `<svg viewBox="0 0 ${W} ${H}" class="hidden sm:block w-full h-auto" role="img" aria-label="${escapeHtml(desc)}"><title>${escapeHtml(desc)}</title>`;
  for (let i = 0; i < n - 1; i++) {
    h += `<line class="flow-arrow fa-${i + 1}" x1="${xs[i] + 36}" y1="55" x2="${xs[i + 1] - 40}" y2="55" stroke="#9AA0A6" stroke-width="3" stroke-linecap="round"/>`
      + `<path class="flow-arrow fa-${i + 1}" d="M${xs[i + 1] - 46} 47 L${xs[i + 1] - 38} 55 L${xs[i + 1] - 46} 63" fill="none" stroke="#9AA0A6" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`;
  }
  nodes.forEach((nd, i) => { h += _flowNodeSvg(nd, i, xs[i], 55, hLabel); });
  h += '</svg>';

  const rowH = 86, VH = n * rowH, VW = 320;
  const vLabel = { max: 22, anchor: 'start', x: (cx) => cx + 46, y: (cy) => cy - 2 };
  let v = `<svg viewBox="0 0 ${VW} ${VH}" class="sm:hidden w-full h-auto" role="img" aria-label="${escapeHtml(desc)}"><title>${escapeHtml(desc)}</title>`;
  for (let i = 0; i < n - 1; i++) {
    const y1 = 45 + i * rowH + 36, y2 = 45 + (i + 1) * rowH - 38;
    v += `<line class="flow-arrow fa-${i + 1}" x1="44" y1="${y1}" x2="44" y2="${y2}" stroke="#9AA0A6" stroke-width="3" stroke-linecap="round"/>`
      + `<path class="flow-arrow fa-${i + 1}" d="M36 ${y2 - 8} L44 ${y2} L52 ${y2 - 8}" fill="none" stroke="#9AA0A6" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`;
  }
  nodes.forEach((nd, i) => { v += _flowNodeSvg(nd, i, 44, 45 + i * rowH, vLabel); });
  v += '</svg>';
  return h + v;
}

/* A calm celebration: a ring draws itself, a tick follows, and a few dots drift outwards. */
function successBurstSvg() {
  const colours = ['#1E8E3E', '#F9AB00', '#1A73E8', '#D93025', '#9334E6', '#1E8E3E', '#F9AB00', '#1A73E8'];
  const dots = colours.map((c, i) => `<circle class="sb-dot sb-d${i + 1}" cx="60" cy="60" r="4" fill="${c}"/>`).join('');
  return `<svg viewBox="0 0 120 120" class="w-20 h-20 shrink-0" aria-hidden="true">
    <circle cx="60" cy="60" r="34" fill="#E6F4EA"/>
    <circle class="sb-ring" cx="60" cy="60" r="35" fill="none" stroke="#1E8E3E" stroke-width="5" stroke-linecap="round" transform="rotate(-90 60 60)"/>
    <path class="sb-check" d="M44 62 L56 74 L78 48" fill="none" stroke="#1E8E3E" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>${dots}</svg>`;
}

function trophySvg() {
  return `<svg viewBox="0 0 120 120" class="w-24 h-24 shrink-0 trophy-bob" aria-hidden="true">
    <circle cx="60" cy="60" r="52" fill="#FEF7E0"/>
    <path d="M40 30 H80 V52 C80 66 71 74 60 74 C49 74 40 66 40 52 Z" fill="#F9AB00"/>
    <path d="M40 36 H28 C28 52 34 58 44 60 M80 36 H92 C92 52 86 58 76 60" fill="none" stroke="#F9AB00" stroke-width="5" stroke-linecap="round"/>
    <rect x="54" y="74" width="12" height="12" fill="#F9AB00"/><rect x="42" y="86" width="36" height="8" rx="3" fill="#B06000"/>
    <path d="M52 44 L58 52 L70 38" fill="none" stroke="#FFFFFF" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
    <circle class="sb-dot sb-d2" cx="60" cy="24" r="4" fill="#1A73E8"/><circle class="sb-dot sb-d3" cx="94" cy="40" r="4" fill="#D93025"/><circle class="sb-dot sb-d1" cx="26" cy="40" r="4" fill="#1E8E3E"/></svg>`;
}
