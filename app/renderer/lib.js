// Helpers shared by every screen.

const bridge = window.aw || {
  mode: 'web',
  async call(method, args) {
    const res = await fetch(`/api/${encodeURIComponent(method)}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(args || {}) });
    const body = await res.json().catch(() => null);
    // No answer we understand usually means the site is restarting after an update.
    if (!body) throw new Error(res.status >= 500 ? 'Margo is updating. Try again in a minute.' : 'Something went wrong. Try again in a moment.');
    if (!res.ok) throw new Error(body.error || 'Something went wrong. Try again in a moment.');
    return body.result;
  },
  onEvent(fn) { try { const es = new EventSource('/events'); es.onmessage = (e) => fn(JSON.parse(e.data)); } catch {} },
  pdf: null, snapshot: null, reveal: null, open: (url) => window.open(url, '_blank', 'noopener'),
};
export const aw = bridge;
export const call = (m, a) => bridge.call(m, a);

export const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
export const sparkle = (n = 16) => `<svg width="${n}" height="${n}" viewBox="0 0 20 20" aria-hidden="true"><path d="M10 0 Q10 10 20 10 Q10 10 10 20 Q10 10 0 10 Q10 10 10 0Z" fill="var(--lime)" stroke="var(--star-edge)" stroke-width="1.5"></path></svg>`;
export const tag = (text, kind = 'muted') => `<span class="tag ${kind}">${esc(text)}</span>`;
export const chip = (text, on, attrs = '') => `<button type="button" class="chip" aria-pressed="${on ? 'true' : 'false'}" ${attrs}>${esc(text)}</button>`;
export const radio = (name, value, label, checked) => `<label class="radio"><input type="radio" name="${esc(name)}" value="${esc(value)}" ${checked ? 'checked' : ''}>${esc(label)}</label>`;

export function toast(msg, err = false) {
  document.querySelectorAll('.toast').forEach((t) => t.remove());
  const t = document.createElement('div');
  t.className = 'toast' + (err ? ' err' : '');
  t.setAttribute('role', err ? 'alert' : 'status');
  t.textContent = msg;
  document.body.append(t);
  setTimeout(() => t.remove(), err ? 7000 : 3500);
}

/** Run an action from a button: shows a spinner, reports errors kindly. */
export async function act(btn, fn, { done } = {}) {
  const label = btn?.innerHTML;
  // Quick actions finish before anyone would notice, so the label only changes if the work takes a moment.
  // The button keeps its width either way, so it never shrinks or jumps.
  let timer;
  if (btn) {
    btn.style.minWidth = `${btn.offsetWidth}px`; btn.classList.add('busy');
    timer = setTimeout(() => { if (btn.isConnected) btn.innerHTML = `<span class="spin"></span> ${btn.dataset.busy || 'Working…'}`; }, 400);
  }
  try { const r = await fn(); if (done) toast(done); return r; }
  catch (e) { toast(e.message, true); throw e; }
  finally { clearTimeout(timer); if (btn && btn.isConnected) { btn.classList.remove('busy'); btn.innerHTML = label; btn.style.minWidth = ''; } }
}
export const quiet = (p) => p.catch(() => {});

/**
 * An overlay. Always has an X in the corner; Escape and clicking outside close it too.
 * If something was typed and not saved, it asks before throwing that away.
 */
export function modal(html, { onMount, wide, side, onClose } = {}) {
  const opener = document.activeElement;
  const back = document.createElement('div');
  back.className = `modal-back${side ? ' side' : ''}`;
  back.innerHTML = `<div class="modal" role="dialog" aria-modal="true" style="${wide ? 'width:min(1080px,100%)' : ''}"><button type="button" class="modal-x" aria-label="Close" title="Close (Esc)">×</button>${html}</div>`;
  const box = back.querySelector('.modal');
  let dirty = false;
  box.addEventListener('input', (e) => { if (e.target.matches('textarea, input:not([type=checkbox]):not([type=radio])')) dirty = true; });
  const close = () => { onClose?.(); back.remove(); document.removeEventListener('keydown', key); if (opener?.isConnected) opener.focus?.(); };
  const tryClose = () => {
    if (!dirty) return close();
    if (box.querySelector('.modal-confirm')) return;
    const bar = document.createElement('div');
    bar.className = 'modal-confirm note att row between';
    bar.innerHTML = '<span>You typed something that isn’t saved. Close anyway?</span><span class="row"><button type="button" class="btn small" data-keep>Keep editing</button><button type="button" class="btn small secondary" data-discard>Close without saving</button></span>';
    box.prepend(bar);
    bar.querySelector('[data-keep]').onclick = () => bar.remove();
    bar.querySelector('[data-discard]').onclick = close;
    bar.querySelector('[data-keep]').focus();
  };
  back.addEventListener('click', (e) => {
    if (e.target === back || e.target.closest('.modal-x')) return tryClose();
    if (e.target.closest('[data-close]')) close();
  });
  function key(e) { if (e.key === 'Escape') tryClose(); }
  document.addEventListener('keydown', key);
  document.body.append(back);
  (box.querySelector('input:not([type=hidden]):not([type=file]), textarea, select') || box.querySelector('.modal-x'))?.focus();
  onMount?.(box, close);
  return close;
}

export function readFiles(fileList) {
  return Promise.all([...fileList].map((f) => new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve({ name: f.name, data: String(r.result).split(',')[1] || '' });
    r.onerror = () => reject(new Error(`Couldn't read ${f.name}`));
    r.readAsDataURL(f);
  })));
}

/** Wire a drop zone + hidden file input. */
export function dropZone(el, input, onFiles) {
  el.addEventListener('dragover', (e) => { e.preventDefault(); el.classList.add('over'); });
  el.addEventListener('dragleave', () => el.classList.remove('over'));
  el.addEventListener('drop', (e) => { e.preventDefault(); el.classList.remove('over'); if (e.dataTransfer.files.length) onFiles(e.dataTransfer.files); });
  input.addEventListener('change', () => { if (input.files.length) onFiles(input.files); input.value = ''; });
}

/** Delegate clicks on [data-act] inside root to handlers[name](el, event). */
export function on(root, handlers) {
  root.addEventListener('click', (e) => {
    const el = e.target.closest('[data-act]');
    if (!el || !root.contains(el)) return;
    const fn = handlers[el.dataset.act];
    if (fn) { e.preventDefault(); Promise.resolve(fn(el, e)).catch(() => {}); }
  });
}

export function ago(iso) {
  if (!iso) return '';
  const d = (Date.now() - new Date(iso).getTime()) / 1000;
  if (d < 90) return 'just now';
  if (d < 3600) return `${Math.round(d / 60)} min ago`;
  if (d < 86400) return `${Math.round(d / 3600)} hours ago`;
  const days = Math.round(d / 86400);
  return days === 1 ? 'yesterday' : `${days} days ago`;
}
export const posted = (j) => (j.ageDays == null ? '' : j.ageDays === 0 ? 'Posted today' : j.ageDays === 1 ? 'Posted yesterday' : `Posted ${j.ageDays} days ago`);
export function when(iso) {
  if (!iso) return 'Time not set';
  const d = new Date(iso);
  return d.toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}
// No fit labels on screen (design system v2): everything we show is assumed to fit, and each job gets one plain sentence about why.
// These stay for code that still sorts by them.
export const VERDICT = { strong: ['Strong match', 'good'], good: ['Good match', 'info'], stretch: ['Stretch', 'att'], skip: ['Weak match', 'muted'] };
export const BUCKET = { strong: ['Strong', 'good'], good: ['Good', 'info'], maybe: ['Maybe', 'att'], weak: ['Weak', 'muted'] };
// Tags: mist by default, pink = needs you, lime = good news, plum night = closed.
// Status tags borrow the button colors (design-system.md): New lime, Applied pink, Interview plum night, Closed mist.
export const STATUS_TAG = { found: 'new', saved: 'new', ready: 'new', applied: 'applied', interviewing: 'interview', offer: 'interview', negotiating: 'interview', rejected: 'closed', skipped: 'closed', closed: 'closed' };

/* Speak instead of type. Uses the browser's own speech recognition where it works (Chrome, Edge, Safari).
   The desktop app can't use it, so there we point people to their computer's dictation instead. */
const Speech = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition);
export const canSpeak = () => Boolean(Speech) && !/Electron/.test(navigator.userAgent);
export const dictateHint = () => (/Mac/.test(navigator.platform) ? 'press the Fn key twice to talk instead of type' : 'press Windows + H to talk instead of type');
export function micButton(field) {
  const b = document.createElement('button'); b.type = 'button'; b.className = 'btn secondary small mic'; b.textContent = 'Speak instead';
  let rec = null;
  b.onclick = () => {
    if (rec) { rec.stop(); return; }
    rec = new Speech(); rec.continuous = true; rec.interimResults = true; rec.lang = navigator.language || 'en-US';
    const start = field.value ? `${field.value.trimEnd()} ` : '';
    rec.onresult = (e) => { let said = ''; for (const r of e.results) said += r[0].transcript; field.value = start + said.trim(); field.dispatchEvent(new Event('input')); };
    rec.onerror = (e) => { if (e.error === 'not-allowed') toast('Allow the microphone in your browser to talk instead of type.', true); };
    rec.onend = () => { rec = null; b.textContent = 'Speak instead'; b.setAttribute('aria-pressed', 'false'); };
    rec.start(); b.textContent = 'Stop'; b.setAttribute('aria-pressed', 'true');
  };
  return b;
}

// The voice dials, shared by setup and Profile. Left word = 0, right word = 4.
export const VOICE_DIALS = [['formal', 'Formal', 'Relaxed'], ['warmth', 'Reserved', 'Warm'], ['humor', 'Serious', 'Playful'], ['detail', 'Short', 'Detailed'], ['confidence', 'Modest', 'Confident'], ['color', 'Plain', 'Colorful']];

export function working(text) { return `<div class="working"><span class="spin"></span>${esc(text)}</div>`; }
