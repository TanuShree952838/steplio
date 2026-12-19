/* Shared utilities and first-paint initialisation. Loaded after every feature module. */
// -----------------------------------------------------------------------
// 15. UTILITIES & INIT
// -----------------------------------------------------------------------
function showError(t, m) {
  document.getElementById('global-error-title').textContent = t;
  document.getElementById('global-error-msg').textContent = m;
  document.getElementById('global-error').classList.remove('hidden');
}
function hideError() { document.getElementById('global-error').classList.add('hidden'); }
function escapeHtml(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
function escapeMermaidLabel(s) { return String(s ?? '').replace(/["`<>()[\]{}]/g, ' ').trim(); }
function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

// Boot cleanly
document.getElementById('streak-count').textContent = String(loadStreak().count);
setDuration(15);
setDepth('task_ready');
updateTopNav('learn');
