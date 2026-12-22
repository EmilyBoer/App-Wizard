import { call, esc, toast } from '../lib.js';

// Application answers (Emily, December 22): everything forms ask that isn't on a resume, on its own
// page, separate from Profile. Saved as you go. The extension uses these; blank means we ask you.
const INTRO = {
  'Your address': 'Many forms ask for a full address. It goes into forms only, never onto your resume.',
  'Work eligibility': 'The yes-or-no questions almost every application asks.',
  'Pay and the move': 'Personal, so we never guess. Leave any of them blank and we’ll ask you on the form.',
  'Voluntary self-identification': 'Employers in the US ask these by law, and answering is always optional. Leave one blank and we’ll leave it for you on each form. Whatever you pick here is never shared anywhere else.',
};

export async function render(root) {
  const list = await call('answers.get');
  const groups = [...new Set(list.map((q) => q.group || 'Other questions'))];
  const field = (q) => {
    const id = `a-${esc(q.key)}`;
    const input = q.type === 'choice'
      ? `<select id="${id}" data-key="${esc(q.key)}"><option value="">${q.personal ? 'Leave blank: ask me each time' : 'Not answered yet'}</option>${q.options.map((o) => `<option ${o === q.answer ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`
      : `<input type="text" id="${id}" data-key="${esc(q.key)}" value="${esc(q.answer || '')}" placeholder="${q.personal ? 'Leave blank to be asked each time' : ''}">`;
    return `<div class="ans-row"><label for="${id}">${esc(q.question)}</label>${input}</div>`;
  };
  root.innerHTML = `<div class="page answers-page" style="max-width:920px">
<div class="head"><div><h1>Application answers</h1><p class="muted">What application forms ask that isn’t on your resume. Fill them in once; the extension uses them on every form. Saved as you type.</p></div></div>
${groups.map((g) => `<section class="ans-group"><h2>${esc(g)}</h2>${INTRO[g] ? `<p class="small muted">${INTRO[g]}</p>` : ''}<div class="ans-box">${list.filter((q) => (q.group || 'Other questions') === g).map(field).join('')}</div></section>`).join('')}
</div>`;
  const byKey = Object.fromEntries(list.map((q) => [q.key, q]));
  const save = async (el) => {
    const q = byKey[el.dataset.key];
    try { await call('answers.save', { key: q.key, question: q.question, answer: el.value.trim() }); toast('Saved.'); } catch (e) { toast(e.message, true); }
  };
  root.querySelectorAll('select[data-key]').forEach((el) => (el.onchange = () => save(el)));
  root.querySelectorAll('input[data-key]').forEach((el) => (el.onchange = () => save(el)));
}
