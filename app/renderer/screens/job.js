import { call, esc, tag, act, toast, on, modal, posted, STATUS_TAG, working, aw, canSpeak } from '../lib.js';

const FIT = { direct: ['Direct', 'var(--good)'], related: ['Related', 'var(--info)'], gap: ['Fill in', 'var(--attention)'] };

export async function render(root, [jobId, then], app) {
  let profile = await call('profile.get');
  const bulletText = (id) => { for (const r of profile.roles) for (const b of r.bullets) if (b.id === id) return b.text; return null; };
  const paint = async () => {
    const j = await call('jobs.get', { id: jobId });
    const m = j.match;
    const resume = j.documents.find((d) => d.kind === 'resume'), letter = j.documents.find((d) => d.kind === 'letter');
    const t = j.tracker;
    root.innerHTML = `<div class="page"><div>
<section class="main job-main">
  <a href="#/dashboard" class="small job-back">← All jobs</a>
  <div class="job-head"><div class="row">${t ? tag(trLabel(t.status), STATUS_TAG[t.status]) : ''}<span class="small muted">${esc(posted(j))}</span></div>
  <h1>${esc(j.title)}</h1><div style="font-size:18px">${esc([j.company, j.location, j.payText].filter(Boolean).join(' · '))}</div>
  ${j.url ? `<a href="${esc(j.url)}" target="_blank" rel="noopener" class="small job-post">View the job posting</a>` : ''}</div>
  ${j.hiddenBecause?.length ? `<div class="note att">Hidden from your matches: ${esc(j.hiddenBecause.join(' '))}</div>` : ''}
  ${!j.description ? `<section class="card featured"><h2>Paste the job description</h2><p class="muted">${j.fromAlert ? `${esc(j.fromAlert)} doesn’t let us read the job. ` : ''}View the job posting, copy the description, and paste it here so we can check the fit and write your application.</p>
  ${j.searchUrl ? `<div class="row"><a class="btn secondary" href="${esc(j.searchUrl)}" target="_blank" rel="noopener">Find this job online</a>${j.alertPosted || j.alertPay ? `<span class="small muted">${esc([j.alertPay, j.alertPosted].filter(Boolean).join(' · '))}</span>` : ''}</div>` : ''}
  <div class="grid"><input type="text" id="tt" value="${esc(j.title)}" placeholder="Title"><input type="text" id="tc" value="${esc(j.company)}" placeholder="Company"><input type="text" id="tl" value="${esc(j.location || '')}" placeholder="Location"></div><textarea id="td" style="min-height:180px"></textarea><button class="btn primary" data-act="settext" style="align-self:flex-start">Save</button></section>` : ''}

  ${j.description ? `<section class="stack"><h2>Your application</h2>
  ${appState(t, resume)}
  <div class="app-cards">
    <div class="app-card">${resume ? tag(resume.status === 'final' ? 'Done' : 'Draft', resume.status === 'final' ? 'good' : 'att') : tag('Not yet', 'muted')}<b>Tailored resume</b><span class="small muted">${resume ? `${esc(resume.checks?.length ? resume.checks[0] : 'Every line traced to your profile.')}` : 'Built only from your profile.'}</span>${resume ? `<a href="#/doc/${resume.id}">Review</a>` : ''}</div>
    <div class="app-card">${letter ? tag(letter.checks?.length ? 'Check' : letter.status === 'final' ? 'Done' : 'Draft', letter.checks?.length ? 'att' : letter.status === 'final' ? 'good' : 'att') : tag('Not yet', 'muted')}<b>Cover letter</b><span class="small muted">${letter ? esc(letter.checks?.length ? letter.checks.join(' ') : 'In your voice, every fact checked.') : 'In your voice.'}</span>${letter ? `<a href="#/doc/${letter.id}">Review</a>` : ''}</div>
    <div class="app-card">${tag('Your call', 'att')}<b>Form answers</b><span class="small muted">Saved answers are filled in for you. Anything personal you haven’t saved, we ask you.</span><a href="#/answers">Your saved answers</a></div>
  </div>
  <div class="row">
    ${!resume ? `<button class="btn primary big" data-act="make" data-busy="Writing your application…">Draft application</button>` : sent(t) ? `<button class="btn" data-act="apply">Open the application again</button>` : `<button class="btn primary big" data-act="apply">Open and fill application</button>`}
    ${resume ? '<button class="btn" data-act="make" data-busy="Writing…">Make a new version</button>' : ''}
    ${sent(t) ? `<button class="btn secondary" data-act="cheat">${t.status === 'interviewing' ? 'Interview prep' : 'Interviewing'}</button>` : ''}
    <span data-progress="docs" class="small muted"></span>
  </div>
  <div class="row">${resume && !sent(t) && !t?.openedAt ? '<button class="btn small" data-act="applied">I already sent it</button>' : ''}${!t ? '<button class="btn small" data-act="save">Save to tracker</button>' : ''}${sent(t) ? '' : '<button class="btn small" data-act="no">Not for me</button>'}</div>
  </section>

  <section class="stack"><h2>How it fits</h2>
  ${m ? `
  ${(() => { // Emily, December 20: the four fit boxes as rows, and "They want" plus "Have you done this?" as one list.
    // Emily, December 22: the summary and the four checks as one card, led by a plain verdict.
    const tile = (label, value, note, ok) => `<div class="fit-cell"><span class="fit-label">${label}</span><b class="fit-val"${ok === false ? ' style="color:var(--attention)"' : ''}>${value}</b><span class="small muted">${esc(note || '')}</span></div>`;
    const must = m.mustHaves || [];
    const gaps = must.map((x, i) => (x.fit === 'gap' ? i : -1)).filter((i) => i >= 0);
    // Closest thing in their vault, so they have a starting point: the bullet sharing the most words with the ask.
    const words = (t) => new Set(String(t).toLowerCase().match(/[a-z0-9]{4,}/g) || []);
    const all = profile.roles.flatMap((r) => r.bullets.filter((bb) => !bb.variantOf).map((bb) => ({ text: bb.text, where: r.company })));
    const closest = (want) => { const w = words(want); let best = null, score = 0; for (const x of all) { const n = [...words(x.text)].filter((y) => w.has(y)).length; if (n > score) { score = n; best = x; } } return score >= 2 ? best : null; };
    const roleOpts = profile.roles.map((r) => `<option value="${r.id}">${esc(r.title)} · ${esc(r.company)}</option>`).join('');
    const met = must.filter((x) => x.fit !== 'gap').length;
    const off = /off|pivot|step down/i.test(m.direction?.label || '');
    // Emily, December 22: one scale everywhere (Strong, Medium, Partial fit), and "Overall fit" first.
    const FITW = { strong: 'Strong fit', medium: 'Medium fit', partial: 'Partial fit', low: 'Low fit' };
    // Emily, December 23: 1 of 7 is a low fit. Under a third of the must-haves is Low; under half, or the wrong kind of work, is Partial.
    const share = must.length ? met / must.length : 1;
    const overall = share < 1 / 3 ? 'low' : off || share < 0.5 ? 'partial' : m.qualified?.ok && m.practical?.ok && !/adjacent/i.test(m.direction?.label || '') ? 'strong' : 'medium';
    const dir = { core: 'strong', adjacent: 'medium', off: 'low' }[String(m.direction?.label || '').toLowerCase()] || 'medium';
    const mis = { love: 'strong', fine: 'medium', neutral: 'medium', avoid: 'low' }[String(m.mission?.label || '').toLowerCase()] || 'medium';
    const prac = m.practical?.ok ? 'strong' : 'partial';
    return `<div class="fit-card">
    <div class="fit-top"><p>${esc(m.why)}</p></div>
    <div class="fit-grid">
    ${tile('Overall fit', FITW[overall], `${met} of ${must.length} must-haves`)}
    ${tile('The work you want', FITW[dir], m.direction?.note)}
    ${tile('The company', FITW[mis], m.mission?.note)}
    ${tile('Pay and place', FITW[prac], m.practical?.note)}
    </div>
  </div>
  <h3>What they want</h3>
  <div class="list want-rows">${must.map((x, i) => {
      const gi = gaps.indexOf(i), q = gi >= 0 ? (m.gapQuestions || [])[gi] : null, answered = gi >= 0 ? (m.gapAnswers || {})[gi] : null;
      if (x.fit !== 'gap') return `<div class="want-row"><div class="want-ask">${esc(x.want)}</div><div class="want-have">${esc(bulletText(x.bulletId) || '')}</div><span class="want-fit" style="color:${FIT[x.fit]?.[1]}">${FIT[x.fit]?.[0] || ''}</span></div>`;
      if (answered === 'leave') return '';
      const near = closest(x.want);
      return `<div class="want-row want-gap" data-gap="${gi}"><div class="want-ask">${esc(x.want)}</div><div class="want-have stack-s">${answered === 'no' ? '<span class="muted">You said you don’t have this experience. We won’t claim it.</span>' : answered === 'yes' ? '<span class="muted">Added to your vault.</span>' : `<b>Address this requirement</b>${q && q !== x.want ? `<span class="small muted">${esc(q)}</span>` : ''}${near ? `<span class="small">Closest we have: “${esc(near.text)}” <span class="muted">(${esc(near.where)})</span></span>` : ''}
        <div class="gap-input"><textarea class="gap-text" placeholder="Where, what you did, and what happened. Or tap the mic and just tell us." style="min-height:64px"></textarea><button type="button" class="ask-margo" data-act="askmargo" data-i="${gi}" title="${canSpeak() ? 'Talk to Margo: tell us what you did and we’ll write it up' : 'Tell Margo, and we’ll write it up from what you typed'}" aria-label="Tell Margo">${canSpeak() ? '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M12 14a3 3 0 0 0 3-3V5a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3Zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V21h2v-3.08A7 7 0 0 0 19 11h-2Z"/></svg>' : '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M12 2l1.8 4.9L19 8.7l-4.1 3.4L16.2 17 12 14.3 7.8 17l1.3-4.9L5 8.7l5.2-1.8z"/></svg>'}<span>Tell Margo</span></button></div>
        <p class="tiny muted gap-said" role="status" aria-live="polite"></p>
        <div class="row"><select class="gap-role" aria-label="At which job">${roleOpts}</select><button class="btn small secondary" data-act="gapsave" data-i="${gi}" data-busy="Adding…">Add to vault</button></div>`}</div><span class="want-fit">${answered ? '' : `<button type="button" class="btn link small" data-act="gapleave" data-i="${gi}" title="Take this requirement off the list">Leave out</button>`}</span></div>`;
    }).join('')}</div>`; })()}
  <button class="btn link" data-act="explain" data-force="1" style="align-self:flex-start">Check again</button>`
  : `<div class="row"><span class="muted">${esc((j.scoreReasons || []).join(' · '))}</span><button class="btn secondary" data-act="explain" data-busy="Checking the fit…">Check the fit</button></div>`}
  </section>


  ` : ''}
</section>
</div></div>`;
  };
  on(root, {
    explain: (b) => act(b, async () => { await call('jobs.explain', { id: jobId, force: Boolean(b.dataset.force) }); paint(); }),
    make: (b) => act(b, async () => { await call('docs.make', { jobId }); profile = await call('profile.get'); paint(); app.refresh(); }, { done: 'Your resume and letter are ready to check.' }),
    settext: () => saveText(),
    edittext: async () => { const j = await call('jobs.get', { id: jobId }); modal(`<h2>Job description</h2><textarea id="d2" style="min-height:320px">${esc(j.description)}</textarea><div class="row"><button class="btn primary" id="s2">Save</button><button class="btn" data-close>Cancel</button></div>`, { onMount: (m, close) => { m.querySelector('#s2').onclick = async () => { await call('jobs.setText', { id: jobId, text: m.querySelector('#d2').value }); close(); paint(); }; } }); },
    chat: () => app.openChat(jobId),
    gapyes: (b) => { const row = root.querySelector(`[data-gap="${b.dataset.i}"]`); row.querySelector('.gap-form').classList.remove('hidden'); row.querySelector('.gap-text').focus(); },
    gapleave: async (b) => { await call('jobs.leaveGap', { id: jobId, index: Number(b.dataset.i) }); paint(); },
    gapno: async (b) => { await call('jobs.answerGap', { id: jobId, index: Number(b.dataset.i), yes: false }); paint(); },
    // Ask Margo (Emily, December 20): talk (or type), then Margo writes it as one resume line from only what you said.
    askmargo: async (b) => {
      const row = root.querySelector(`[data-gap="${b.dataset.i}"]`), ta = row.querySelector('.gap-text'), said = row.querySelector('.gap-said');
      const tidy = async () => {
        const raw = ta.value.trim(); if (raw.length < 8) { said.textContent = 'Tell us a little about it first.'; return; }
        said.textContent = 'Margo is writing it up…'; b.disabled = true;
        try { const r = await call('jobs.gapLine', { id: jobId, index: Number(b.dataset.i), said: raw }); ta.value = r.text; said.textContent = 'Written from what you said. Edit anything, then add it to your vault.'; }
        catch (e) { said.textContent = e.message; } finally { b.disabled = false; }
      };
      if (!canSpeak()) return tidy();
      if (b.__rec) { b.__rec.stop(); return; }
      const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
      const rec = new Rec(); rec.continuous = true; rec.interimResults = true; rec.lang = navigator.language || 'en-US';
      const start = ta.value ? `${ta.value.trimEnd()} ` : '';
      rec.onresult = (e) => { let t = ''; for (const r of e.results) t += r[0].transcript; ta.value = start + t.trim(); };
      rec.onerror = (e) => { if (e.error === 'not-allowed') toast('Allow the microphone in your browser to talk to Margo.', true); };
      rec.onend = () => { b.__rec = null; b.classList.remove('listening'); tidy(); };
      b.__rec = rec; rec.start(); b.classList.add('listening'); said.textContent = 'Listening… tap again when you’re done.';
    },
    gapsave: (b) => act(b, async () => {
      const row = root.querySelector(`[data-gap="${b.dataset.i}"]`);
      await call('jobs.answerGap', { id: jobId, index: Number(b.dataset.i), yes: true, answer: row.querySelector('.gap-text').value, roleId: row.querySelector('.gap-role').value });
      profile = await call('profile.get');
      toast('Added to your bullet vault. Checking the fit again…');
      await call('jobs.explain', { id: jobId, force: true }).catch(() => {});
      paint();
    }),
    save: async () => { await call('tracker.add', { jobId }); toast('Saved to your tracker.'); paint(); },
    notyet: () => toast('No rush. It stays in Ready to apply until you send it.'),
    applied: async () => { const j = await call('jobs.get', { id: jobId }); await call('tracker.status', { id: j.tracker.id, status: 'applied' }); toast('Marked as applied. We’ll remind you to follow up in a week.'); paint(); app.refresh(); },
    no: () => modal(`<h2>Not for you?</h2><p class="muted">Tell us why and we’ll show fewer like it.</p><div class="row" id="rs">${['Wrong kind of work', 'Too junior', 'Too senior', 'Pay too low', 'Location', 'Type of employer', 'Title was misleading', 'Something else'].map((r) => `<button class="chip" aria-pressed="false">${r}</button>`).join('')}</div><div class="row"><button class="btn primary" id="sn">Save</button><button class="btn" data-close>Cancel</button></div>`, {
      onMount: (m, close) => {
        m.querySelectorAll('#rs .chip').forEach((c) => (c.onclick = () => c.setAttribute('aria-pressed', c.getAttribute('aria-pressed') === 'true' ? 'false' : 'true')));
        m.querySelector('#sn').onclick = async () => { const reasons = [...m.querySelectorAll('#rs [aria-pressed=true]')].map((c) => c.textContent.replace(/^✓\s*/, '')); const r = await call('jobs.rate', { id: jobId, value: 'no', reasons }); close(); toast(r.newRules?.length ? `Learned: ${r.newRules[0].text}` : 'Got it. We’ll show fewer like this.'); app.go('#/dashboard'); };
      },
    }),
    // Interviewing (Emily, December 23): moves the job to Interviewing and opens its interview, where the cheat sheet is made.
    cheat: async (b) => { const iv = await call('interviews.forJob', { jobId }); app.refresh(); app.go(`#/interview/${iv.id}`); void b; },
    apply: async () => {
      const j = await call('jobs.get', { id: jobId });
      modal(`<h2>Apply</h2><ol class="stack-s" style="padding-left:20px;margin:0">
<li>Download your files: ${j.documents.filter((d) => d.status).slice(0, 2).map((d) => `<a href="#/doc/${d.id}" data-close>${esc(d.file)}.pdf</a>`).join(' and ')}.</li>
<li>Open the application. With the Margo browser extension, press its button on the form to fill it in. <a href="#/help/extension" data-close>Set up the extension</a></li>
<li>Check everything, answer anything marked “needs you”, and press submit yourself.</li>
<li>Come back and tell us you sent it (the extension does this for you when you press “I submitted it”).</li></ol>
<div class="row"><button class="btn primary" id="open">Open the application</button><button class="btn" data-close>Close</button></div>`, { onMount: (m, close) => { m.querySelector('#open').onclick = async () => { aw.open(j.url); try { await call('tracker.opened', { jobId }); } catch {} close(); paint(); app.refresh(); }; } });
    },
  });
  async function saveText() {
    await call('jobs.setText', { id: jobId, text: root.querySelector('#td').value, title: root.querySelector('#tt').value, company: root.querySelector('#tc').value, location: root.querySelector('#tl').value });
    toast('Saved.'); paint();
  }
  root.innerHTML = `<div class="page">${working('Loading…')}</div>`;
  await paint();
  // "Draft application" on a job card lands here and starts drafting straight away.
  if (then === 'draft') { history.replaceState(null, '', `#/job/${encodeURIComponent(jobId)}`); root.querySelector('.btn.primary[data-act="make"]')?.click(); }
}
const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : '');
const trLabel = (s) => ({ found: 'Found', saved: 'Saved', ready: 'Ready to apply', applied: 'Applied', interviewing: 'Interviewing', offer: 'Offer', negotiating: 'Negotiating', rejected: 'Not moving forward', skipped: 'Skipped', closed: 'Closed' })[s] || s;

// Where the application stands (Emily, December 23: "understand when someone has applied and when they still need to fill out the application").
const SENT = ['applied', 'interviewing', 'offer', 'negotiating', 'rejected'];
function sent(t) { return Boolean(t && SENT.includes(t.status)); }
function appState(t, resume) {
  const day = (iso) => iso ? new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : '';
  const step = !resume ? 1 : sent(t) ? 3 : 2;
  const steps = ['Files made', 'Fill in and send the application', 'Applied'];
  const bar = `<ol class="app-steps">${steps.map((x, i) => `<li class="${i + 1 < step || step === 3 ? 'done' : i + 1 === step ? 'now' : ''}"><span>${i + 1 < step || step === 3 ? '✓' : i + 1}</span>${esc(x)}</li>`).join('')}</ol>`;
  let note = '';
  if (step === 1) note = '<p class="small muted">Draft your application and we’ll make the resume and cover letter for this job.</p>';
  else if (step === 2 && t?.openedAt) note = `<div class="app-ask"><b>You opened the application on ${esc(day(t.openedAt))}. Did you send it?</b><div class="row"><button class="btn small primary" data-act="applied">Yes, I sent it</button><button class="btn small" data-act="notyet">Not yet</button></div></div>`;
  else if (step === 2) note = '<p class="small muted"><b>Not sent yet.</b> Your files are ready. Next: open the application, fill it in and send it.</p>';
  else {
    const fu = (t.followUps || []).find((f) => !f.done);
    note = `<p class="small muted"><b>Sent ${esc(day(t.dateApplied))}.</b> ${t.status === 'applied' ? (fu ? `We’ll remind you to follow up ${esc(day(fu.due))}.` : 'Waiting to hear back.') : `Now: ${esc(trLabel(t.status))}.`}</p>`;
  }
  return `<div class="app-state">${bar}${note}</div>`;
}
