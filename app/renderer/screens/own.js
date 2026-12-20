// Keep your own resume design: pick the file, sort out its fonts, rebuild it and compare with the original.
// Used by setup (one step per screen) and by Profile, Resume design.
import { call, esc, tag, toast, act, readFiles, working, aw } from '../lib.js';

// One click listener per container, whatever is drawn in it now.
function bind(el, handlers) {
  el._acts = handlers;
  if (el._bound) return;
  el._bound = true;
  el.addEventListener('click', (e) => { const b = e.target.closest('[data-act]'); const fn = b && el.contains(b) && el._acts?.[b.dataset.act]; if (fn) { e.preventDefault(); Promise.resolve(fn(b, e)).catch(() => {}); } });
}

const PAGE = { w: 816, h: 1056 };
// Every page of a PDF as pictures, the same in every browser (built-in PDF viewers don't show inside pages everywhere).
let pdfLib;
async function pdfPages(base64, width) {
  pdfLib ||= await import(new URL('../vendor/pdfjs/pdf.min.mjs', import.meta.url).href).then((m) => { m.GlobalWorkerOptions.workerSrc = new URL('../vendor/pdfjs/pdf.worker.min.mjs', import.meta.url).href; return m; });
  const doc = await pdfLib.getDocument({ data: Uint8Array.from(atob(base64), (c) => c.charCodeAt(0)) }).promise;
  const out = [];
  for (let n = 1; n <= Math.min(doc.numPages, 3); n++) {
    const page = await doc.getPage(n); const vp = page.getViewport({ scale: 1 }); const v = page.getViewport({ scale: Math.max(1, width / vp.width) });
    const c = document.createElement('canvas'); c.width = v.width; c.height = v.height; c.style.cssText = 'width:100%;display:block;' + (n > 1 ? 'border-top:2px dashed var(--plum-night)' : '');
    await page.render({ canvasContext: c.getContext('2d'), viewport: v }).promise; out.push(c);
  }
  return out;
}

/** Is this font installed on this computer? (Compare text width against two fallbacks.) */
export function installed(family) {
  const c = document.createElement('canvas').getContext('2d');
  const text = 'mmmmmmmmmmlliWWQ@#0123456789';
  return ['monospace', 'serif', 'sans-serif'].some((fb) => {
    c.font = `72px ${fb}`; const base = c.measureText(text).width;
    c.font = `72px "${family}", ${fb}`; return c.measureText(text).width !== base;
  });
}

// ---------- which resume ----------
export function sourceList(sources, chosen) {
  if (!sources.length) return '<div class="note att">To keep your design, add your resume as a PDF or Word file (or a screenshot of it) in the first step.</div>';
  if (sources.length === 1) return `<p class="small muted">From <b>${esc(sources[0].name)}</b>.</p><input type="hidden" name="src" value="${sources[0].id}">`;
  return `<b class="small">Which resume has the look you want?</b><div class="stack-s">${sources.map((s, i) => `<label class="radio"><input type="radio" name="src" value="${s.id}" ${(chosen ? s.id === chosen : i === 0) ? 'checked' : ''}>${esc(s.name)}</label>`).join('')}</div>`;
}

// ---------- fonts ----------
const STATUS = {
  free: ['Ready', 'good', 'A free font. We load it for you.'],
  uploaded: ['Uploaded', 'good', 'Your font file is saved in Margo.'],
  here: ['On this computer', 'good', 'Works here. If you use Margo on another computer, upload the font file.'],
  missing: ['Needs the font file', 'att', ''],
};

export async function fontsPanel(el, { compact = false, onChange } = {}) {
  const { own } = await call('own.get');
  const fonts = own?.fonts || [];
  const status = (f) => (f.status === 'system' ? (installed(f.family) ? 'here' : 'missing') : f.status);
  const needs = fonts.filter((f) => status(f) === 'missing');
  if (!compact && fonts.length) {
    // Setup: show each font as it will really look, and keep the upload steps folded away until they want them.
    const fams = [...new Set(fonts.flatMap((f) => [f.use, f.status === 'free' ? f.family : null]).filter(Boolean))];
    if (fams.length && !document.querySelector('link[data-preview-fonts]')) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.dataset.previewFonts = '1'; l.href = `https://fonts.googleapis.com/css2?${fams.map((f) => `family=${encodeURIComponent(f)}:wght@400;700`).join('&')}&display=swap`; document.head.append(l); }
    const sample = 'Led the move of 1,200 pages to a new CMS with no missed launches.';
    el.innerHTML = `<div class="font-cards">${fonts.map((f) => { const s = status(f); const ready = s !== 'missing'; return `<section class="font-card">
  <div class="tiny muted">Your resume uses</div><div class="font-name" style="font-family:'${esc(s === 'free' ? f.family : f.use)}',var(--display)">${esc(f.family)}</div>
  ${ready ? `<p class="small"><span class="file-mark" aria-hidden="true" style="display:inline-grid;vertical-align:middle;margin-right:6px">✓</span>${esc(STATUS[s][2])}</p>`
    : `<p class="small muted">Until you add it, we use <b>${esc(f.use)}</b>${f.exactWidths ? ', which has the same letter widths, so lines break the same way' : ', the closest free match'}. Here’s how it reads:</p>
  <div class="font-sample" style="font-family:'${esc(f.use)}',sans-serif"><b>Your Name</b><br>${esc(sample)}</div>
  <details class="font-own"><summary>I’d rather use ${esc(f.family)}</summary><div class="stack-s">
  <div><b>Mac:</b> open Font Book, find ${esc(f.family)}, right-click it and choose Show in Finder. Upload every file for it (regular, bold, italic).</div>
  <div><b>Windows:</b> open C:\\Windows\\Fonts, copy its files to your desktop, then upload them.</div>
  <div><b>Canva or a paid font:</b> Canva doesn’t let you download its fonts. If you bought the font, use the files you got.</div>
  <div class="tiny muted">Only upload fonts you’re allowed to use. They stay in Margo and go into your PDFs.</div>
  <label class="btn small primary">Upload ${esc(f.family)}<input type="file" class="sr" multiple accept=".ttf,.otf,.woff,.woff2" data-upload="${esc(f.family)}"></label></div></details>`}
</section>`; }).join('')}</div>`;
  } else el.innerHTML = !fonts.length
    ? `<div class="note info">${own?.fromImage ? 'This is a picture, so the fonts aren’t listed inside it. We’ll name them when we rebuild your design, and you can upload them then in Profile, Resume design.' : 'We couldn’t find font names in this file. We’ll name them when we rebuild your design.'}</div>`
    : `<div class="list">${fonts.map((f) => { const s = status(f); const [label, kind, note] = STATUS[s]; return `<div class="item own-font">
  <div class="grow"><div class="own-font-name" style="font-family:'${esc(f.family)}','${esc(f.use)}',sans-serif">${esc(f.family)}</div>
  <div class="small muted">${s === 'missing' ? `Until you upload it, we use <b>${esc(f.use)}</b>${f.exactWidths ? ', which has the same letter widths, so lines break the same way' : ', the closest free match'}.` : esc(note)}${f.guessed ? ' <span class="tiny">(identified by looking at your resume)</span>' : ''}</div></div>
  ${tag(label, kind)}${s === 'missing' ? `<label class="btn small secondary">Upload<input type="file" class="sr" multiple accept=".ttf,.otf,.woff,.woff2" data-upload="${esc(f.family)}"></label>` : ''}</div>`; }).join('')}</div>
${needs.length ? `<details class="small"${compact ? '' : ' open'}><summary>Where do I find font files?</summary><div class="stack-s" style="padding-top:8px">
<div><b>Mac:</b> open Font Book, find the font, right-click it and choose Show in Finder. Upload every file for it (regular, bold, italic).</div>
<div><b>Windows:</b> open C:\\Windows\\Fonts, copy the font’s files to your desktop, then upload them.</div>
<div><b>Canva or a paid font:</b> Canva doesn’t let you download its fonts. If you bought the font, use the files you got. Otherwise the closest match works well.</div>
<div class="tiny muted">Only upload fonts you’re allowed to use. They stay in Margo and go into your PDFs.</div></div></details>` : ''}`;
  el.querySelectorAll('[data-upload]').forEach((inp) => (inp.onchange = async () => {
    const files = await readFiles(inp.files);
    let ok = 0;
    for (const f of files) { try { const r = await call('design.uploadFont', f); ok++; if (r.warning) toast(r.warning, true); } catch (e) { toast(e.message, true); } }
    if (ok) toast(`${inp.dataset.upload} uploaded.`);
    await fontsPanel(el, { compact, onChange }); onChange?.();
  }));
  return { needs: needs.length, total: fonts.length };
}

// ---------- rebuild and compare ----------
/** Build (if needed), check against the original once, then show both side by side with ways to fix. */
export async function compareView(el, { auto = true, onSettled } = {}) {
  let st = await call('own.get');
  if (!st.own) { el.innerHTML = '<div class="note att">Pick the resume whose look you want to keep first.</div>'; return; }
  const progressLine = '<span data-progress="own" class="small muted"></span>';
  if (!st.own.template) {
    el.innerHTML = working('Rebuilding your design. This takes about a minute…') + progressLine;
    try { st.own = await call('own.build'); } catch (e) { el.innerHTML = `<div class="note alert">${esc(e.message)}</div><div class="row"><button class="btn secondary" data-act="retry">Try again</button></div>`; bind(el, { retry: () => compareView(el, { auto, onSettled }) }); return; }
    if (auto && aw.snapshot) {
      el.innerHTML = working('Checking it against your original and fixing differences…') + progressLine;
      try { st.own = await call('own.refine', { snapshot: await snapshot() }); } catch { /* the first rebuild is still fine */ }
    }
  }
  await paint();

  async function paint() {
    const [orig, prev] = await Promise.all([call('own.original'), call('own.preview')]);
    const o = st.own;
    el.innerHTML = `<div class="own-compare">
  <figure><figcaption>Your original</figcaption><div class="own-sheet" id="own-orig"></div></figure>
  <figure><figcaption>Our rebuild <span class="tiny muted">with the same words</span></figcaption><div class="own-sheet"><div class="own-scale"><iframe id="own-frame" title="Rebuilt design" scrolling="no"></iframe></div></div></figure>
</div>
${o.note ? `<p class="small">${esc(o.note)}</p>` : ''}
${o.lastFixes?.length ? `<div class="note info small"><b>Just fixed:</b> ${o.lastFixes.map(esc).join('; ')}</div>` : ''}
${(() => { const swap = (o.fonts || []).filter((f) => !['free', 'uploaded'].includes(f.status) && f.use && f.use !== f.family); return swap.length ? `<details class="card tight own-fonts-note"><summary>We’re using ${swap.map((f) => `<b>${esc(f.use)}</b> for ${esc(f.family)}`).join(', ').replace(/, ([^,]*)$/, ' and $1')}. Want your original font?</summary><div id="own-fonts" class="stack-s"></div></details>` : ''; })()}
${o.missing?.length ? `<div class="note att small"><b>${o.missing.length === 1 ? 'One line from your original isn’t' : `${o.missing.length} lines from your original aren’t`} in the rebuild yet.</b> ${o.missing.slice(0, 6).map((l) => `“${esc(l)}”`).join(' · ')}${o.missing.length > 6 ? ' …' : ''} <button type="button" class="btn small link" data-act="addmissing" data-busy="Adding them…">Add them</button></div>` : ''}
${o.leftOut?.length ? `<p class="small muted">Left out on purpose: ${o.leftOut.map(esc).join(', ')}. Hiring systems can’t read graphics, so they can hurt more than help.</p>` : ''}
<div class="card tight stack-s"><label class="field">See something different? Tell us.<textarea id="own-notes" placeholder="e.g. The name should be bigger, the dates are bold in my original, there’s more space between jobs" style="min-height:70px"></textarea></label>
<div class="row"><button class="btn secondary" data-act="fix" data-busy="Fixing…">Fix it</button>${aw.snapshot ? '<button class="btn" data-act="again" data-busy="Comparing…">Compare again</button>' : ''}${o.canUndo ? '<button class="btn" data-act="undo">Undo last fix</button>' : ''}<button class="btn link" data-act="rebuild" data-busy="Rebuilding…">Start the rebuild over</button>${progressLine}</div></div>`;
    // the original: PDF in the browser's viewer, a picture as is, Word as a note
    const box = el.querySelector('#own-orig');
    if (orig?.mime === 'application/pdf') { box.innerHTML = ''; box.style.aspectRatio = 'auto'; try { for (const c of await pdfPages(orig.base64, box.clientWidth * 2)) box.append(c); } catch { box.innerHTML = '<div class="note muted small" style="margin:16px">We couldn’t draw your original here. Open it next to this window to compare.</div>'; } }
    else if (orig?.mime?.startsWith('image/')) box.innerHTML = `<img src="data:${orig.mime};base64,${orig.base64}" alt="Your original resume">`;
    else box.innerHTML = `<div class="note muted small" style="margin:16px">Word files can’t be shown here. Open ${esc(orig?.name || 'your resume')} next to this window to compare.</div>`;
    const frame = el.querySelector('#own-frame');
    frame.srcdoc = prev.html;
    // Show the whole rebuild, however long: the sheet grows past one page, with a dashed line where page 2 starts (2026-12-19).
    const fit = () => { const sheet = frame.closest('.own-sheet'); const sc = sheet.clientWidth / PAGE.w; const docH = Math.max(PAGE.h, frame.contentDocument?.documentElement?.scrollHeight || 0); frame.style.width = PAGE.w + 'px'; frame.style.height = docH + 'px'; frame.parentElement.style.transform = `scale(${sc})`; sheet.style.height = docH * sc + 'px'; sheet.style.aspectRatio = 'auto'; sheet.querySelectorAll('.own-break').forEach((x) => x.remove()); for (let y = PAGE.h; y < docH - 4; y += PAGE.h) { const line = document.createElement('div'); line.className = 'own-break'; line.style.top = y * sc + 'px'; line.innerHTML = '<span>Page ' + (Math.round(y / PAGE.h) + 1) + '</span>'; sheet.append(line); } };
    frame.onload = fit; new ResizeObserver(fit).observe(el.querySelector('.own-compare'));
    // Fonts live here, beside the preview, instead of on a screen of their own (2026-12-19).
    const fbox = el.querySelector('#own-fonts');
    if (fbox) el.querySelector('.own-fonts-note').addEventListener('toggle', function once(e) { if (!e.target.open) return; e.target.removeEventListener('toggle', once); fontsPanel(fbox, { onChange: async () => { st = await call('own.get'); const pv = await call('own.preview'); frame.srcdoc = pv.html; } }); });
    bind(el, {
      fix: (b) => act(b, async () => { const notes = el.querySelector('#own-notes').value.trim(); if (!notes) throw new Error('Tell us what looks different first.'); st.own = await call('own.refine', { notes, snapshot: await snapshot() }); await paint(); }),
      again: (b) => act(b, async () => { st.own = await call('own.refine', { snapshot: await snapshot() }); await paint(); }),
      addmissing: (b) => act(b, async () => { st.own = await call('own.refine', { notes: `Put these lines from my original back in, in their sections: ${(st.own.missing || []).join('; ')}` }); await paint(); }),
      undo: async () => { await call('own.undo'); st = await call('own.get'); await paint(); },
      rebuild: (b) => act(b, async () => { st.own = await call('own.build'); await paint(); }),
    });
    onSettled?.(st.own);
  }
}

async function snapshot() {
  if (!aw.snapshot) return null;
  const { html } = await call('own.preview');
  return aw.snapshot({ html, width: PAGE.w, height: PAGE.h });
}
