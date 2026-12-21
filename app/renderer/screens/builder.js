// Setup, TurboTax-style: one question per screen on first sign-in.
// The answers build "Your setup", where every choice can be changed later.
import { call, esc, tag, chip, radio, act, toast, on, readFiles, dropZone, modal, posted, sparkle, working, canSpeak, dictateHint, micButton, VOICE_DIALS } from '../lib.js';
import { embed as embedPage } from './setup.js';
import { sourceList, fontsPanel, compareView } from './own.js';

const KIND = { resume: ['Resume', 'good'], linkedin: ['LinkedIn', 'good'], review: ['Review', 'good'], portfolio: ['Work sample', 'good'], writing: ['Your writing', 'info'], personality: ['Personality', 'muted'], job_posting: ['Job you want', 'att'], other: ['Other', 'muted'] };
const NO_REASONS = ['Wrong kind of work', 'Too junior', 'Too senior', 'Pay too low', 'Location', 'Type of employer', 'Title was misleading', 'Something else'];
const RATE_TARGET = 10;

// Each question: id, ask (the headline), help, when(st) to include it, body(st, ui), mount(el, st, ui), next(el, st) → false to stay, skip text.
const Q = [
  { id: 'welcome', ask: 'Let’s get you started.', help: 'This process takes about 15 minutes, and it goes faster if you have everything in one place. Here’s what we need you to gather.', cta: 'Next',
    body: () => `<ul class="gather">${[['Your resumes from about the last 10 years', 'Every version, even the old ones. Each one has something the others don’t.'], ['Old cover letters', 'The ones you were proud of teach us how you write letters.'], ['Something you wrote yourself', 'A long email, a post, a note to a coworker. This is how we learn your voice.'], ['Your LinkedIn username', 'And the PDF of your profile, if you can grab it.'], ['A few job postings you like', 'Two to four you’d apply to tomorrow, and any you’ve interviewed for.']].map(([t, d]) => `<li><b>${t}</b><span>${d}</span></li>`).join('')}</ul>
<section class="card tight stack claude-help">${sparkle(28)}<span class="eyebrow">Optional shortcut</span><b class="claude-help-title">Let Claude or ChatGPT find this stuff for you</b><p class="small">Paste this prompt into your own Claude or ChatGPT account, and it hands back everything you need to upload here, in order. <b>What you’ll need:</b> Claude connectors set up to wherever your files are kept, like Gmail or Google Drive.</p><div class="row"><button type="button" class="btn secondary" data-copyprompt>Copy the prompt</button></div><span class="tiny" data-copied></span><p class="small">Otherwise, gather as you go and just press Next.</p></section>`,
    mount(el) {
      el.querySelector('[data-copyprompt]').onclick = async () => {
        const said = document.querySelector('.claude-help [data-copied]');
        try { await navigator.clipboard.writeText(GATHER_PROMPT); said.textContent = 'Copied. Paste it into Claude or ChatGPT.'; }
        catch { said.textContent = 'Your browser blocked copying. Try again, or allow clipboard access.'; }
      };
      // The Claude prompt is optional, so it sits below the Next button.
      const help = el.querySelector('.claude-help'); const foot = document.getElementById('qfoot');
      if (help && foot) foot.after(help);
      // The heading and intro fade in word by word (still for anyone who prefers less motion).
      document.querySelectorAll('#screen h1, #screen h1 + p').forEach((n, k) => {
        if (n.dataset.faded) return; n.dataset.faded = '1';
        const words = n.textContent.split(/(\s+)/);
        n.innerHTML = words.map((w) => (/^\s+$/.test(w) ? w : `<span class="fade-word">${esc(w)}</span>`)).join('');
        n.querySelectorAll('.fade-word').forEach((sp, j) => sp.style.setProperty('--d', `${(k * 0.6) + j * 0.06}s`));
      });
    } },

  { id: 'resume', ask: 'Let’s start with your resumes, all of them.', help: 'Drop in every resume you have: old ones, different versions, ones made for different jobs. We put them all together to learn your full work history and build your bullet vault.',
    body: (st) => `${st.materials.length ? '' : aiTip('resumes', 'Not sure where they all are?', 'ask it to find every version of your resume in your email and files.')}<section class="drop" id="drop">${sparkle(28)}<div style="font-family:var(--display);font-size:22px;font-weight:700">Drop your resumes here</div><div class="muted small">As many as you have. PDF, Word, text or screenshots.</div><label class="btn secondary">Choose files<input type="file" multiple class="sr" id="files" accept=".pdf,.docx,.txt,.md,.png,.jpg,.jpeg,.webp"></label><div data-progress="materials" class="small muted" aria-live="polite"></div></section>
${st.materials.length ? `<div class="files">${st.materials.map((m) => `<div class="file${m.problem ? ' bad' : ''}"><span class="file-mark" aria-hidden="true">${m.problem ? '!' : '✓'}</span><div class="grow"><div class="file-name">${esc(m.name)}</div><div class="file-note">${esc(m.problem || (m.waiting ? 'Added' : m.summary) || 'Added')}</div></div><button class="file-x" data-act="rmfile" data-id="${m.id}" aria-label="Remove ${esc(m.name)}">×</button></div>`).join('')}</div>` : ''}
${st.materials.length ? `<p class="small"><b>${st.materials.length} file${st.materials.length === 1 ? '' : 's'} added.</b> ${st.materials.length < 3 ? 'Got more? Older or different versions help.' : 'Great, the more the better.'}</p>` : ''}`,
    mount(el, st, ui) {
      dropZone(el.querySelector('#drop'), el.querySelector('#files'), async (files) => {
        el.querySelector('[data-progress]').innerHTML = `<span class="spin"></span> Reading ${files.length} file${files.length > 1 ? 's' : ''}…`;
        try { const added = await call('materials.add', { files: await readFiles(files), defer: true }); const moved = added.filter((m) => m.kind === 'job_posting').length; if (moved) toast(`${moved} file${moved > 1 ? 's' : ''} looked like a job posting, so we saved it as a job you want.`); } catch (e) { toast(e.message, true); }
        ui.repaint();
      });
      on(el, { rmfile: async (b) => { await call('materials.remove', { id: b.dataset.id }); ui.repaint(); } });
    },
    next(el, st) { if (!st.hasResume) { toast('Add at least one resume or your LinkedIn PDF to continue.', true); return false; } call('builder.prepareProfile').catch(() => {}); } },

  { id: 'linkedin', ask: 'Now your LinkedIn.', help: 'Paste your LinkedIn profile link, or save your profile as a PDF and drop it here.', skip: 'I’m not on LinkedIn',
    body: (st) => { const li = st.materials.filter((m) => m.kind === 'linkedin'); return `<label class="field"><span>Your LinkedIn profile link</span><input type="text" id="li" value="${esc(st.profile.contact?.linkedin || '')}" placeholder="linkedin.com/in/your-name" autocomplete="off"></label>
<div class="or-rule"><span>or</span></div>
<section class="drop" id="lidrop">${sparkle(28)}<div style="font-family:var(--display);font-size:22px;font-weight:700">Drop your LinkedIn PDF here</div><div class="muted small" style="max-width:460px"><a href="https://www.linkedin.com/in/me/" target="_blank" rel="noopener">Open your profile</a>, press the <b>three dots (…)</b> or <b>More</b> under your name, then choose <b>Save to PDF</b>.</div><label class="btn secondary">Choose file<input type="file" class="sr" id="lifile" accept=".pdf"></label></section>
${li.length ? `<div class="files">${li.map((m) => `<div class="file"><span class="file-mark" aria-hidden="true">✓</span><div class="grow"><div class="file-name">${esc(m.name)}</div><div class="file-note">Added</div></div><button class="file-x" data-act="rmfile" data-id="${m.id}" aria-label="Remove ${esc(m.name)}">×</button></div>`).join('')}</div>` : ''}`; },
    mount(el, st, ui) {
      dropZone(el.querySelector('#lidrop'), el.querySelector('#lifile'), async (files) => {
        const link = el.querySelector('#li').value.trim();
        try { if (link) await call('profile.setLinkedIn', { value: link }); await call('materials.add', { files: await readFiles(files), defer: true, kind: 'linkedin' }); toast('LinkedIn added.'); } catch (e) { toast(e.message, true); }
        ui.repaint();
      });
      on(el, { rmfile: async (b) => { await call('materials.remove', { id: b.dataset.id }); ui.repaint(); } });
    },
    async next(el, st) {
      const link = el.querySelector('#li').value.trim();
      if (!link && !st.materials.some((m) => m.kind === 'linkedin')) { toast('Add your profile link or the PDF, or press “I’m not on LinkedIn”.', true); return false; }
      if (link) { try { await call('profile.setLinkedIn', { value: link }); } catch (e) { toast(e.message, true); return false; } }
      call('builder.prepareProfile').catch(() => {});
    } },

  { id: 'found', enter: () => call('builder.vault'), ask: 'Let’s build your bullet vault.', help: 'We’ve combined every line from your resumes into one vault, sorted under each job. For each job you apply to, we pull the lines that match what it asks for. Before we finish your vault, clear up anything your files disagree on, and sharpen any line that’s missing a detail. You can change any of this later in your Profile.',
    body: () => `<div id="vault" class="stack">${working('Opening your vault…')}</div>`,
    mount(el, st, ui) { vaultScreen(el.querySelector('#vault'), ui); },
    async next(el) {
      const p = await call('profile.get');
      if (p.conflicts.some((c) => c.chosen == null)) { toast('Settle the things that don’t match first. Pick whichever is right, or type it.', true); return false; }
    } },

  { id: 'interviewed', ask: 'Have you interviewed anywhere recently?', help: 'Even if it was in the past few years and didn’t work out. It’s a strong sign of where you fit, because an employer already pulled you in. Just type the company and the job title, and we’ll find it.', skip: 'I haven’t had interviews lately',
    body: (st) => `${st.interviewed.length ? '' : aiTip('interviews', 'Can’t remember them all?', 'ask it to list the companies and job titles from your interview emails, then type them in here.')}${jobAdder(st.interviewed, 'interviewed')}`, mount: (el, st, ui) => wireAdder(el, 'interviewed', ui) },

  { id: 'fit', ask: 'Add 2 to 4 jobs that suit your background.', help: 'Real jobs you’d apply to tomorrow. Type the company and the job title and we’ll find the posting for you. The more you add, the better we match.',
    body: (st) => `<div class="row"><b>${st.fit.length} of 4 added</b>${st.fit.length >= 2 ? tag(st.fit.length >= 4 ? 'Nice' : 'Enough to go on', 'good') : '<span class="small muted">at least 2</span>'}</div>${jobAdder(st.fit, 'fit')}`, mount: (el, st, ui) => wireAdder(el, 'fit', ui),
    async next(el, st) { const added = await (el.__commitAll?.() || 0); if (st.fit.length + added < 2) { if (added) el.__repaint?.(); toast('Add at least 2 jobs so we can tell what fits.', true); return false; } } },

  { id: 'reach', ask: 'In a dream world, what job would you want?', help: 'Optional, but it helps. Knowing where you’re headed lets us aim a little higher, not only at what you’ve done before. We’ll show you a few like it, not a flood.', skip: 'Skip for now', optional: true,
    body: (st) => jobAdder(st.reach, 'reach', 1), mount: (el, st, ui) => wireAdder(el, 'reach', ui), leave: () => call('builder.prepareWants').catch(() => {}) },

  { id: 'pay', ask: 'What’s the lowest pay you’d take?', help: 'We don’t want to send you jobs you’re not into. Jobs that pay less get hidden; jobs that don’t list pay still show up.', skip: 'I’d rather not say',
    body: (st, ui) => { const floor = st.want.payFloor; const range = floor ? `$${Math.round(floor * 1.1 / 1000)}k to $${Math.round(floor * 1.3 / 1000)}k, depending on the full package` : ''; const pkg = 'I’m flexible, and happy to talk about pay once I know more about the role and the full package.'; const cur = ui.answers.salary || ''; const pick = !cur || cur === pkg ? 'pkg' : cur === range ? 'range' : 'own'; return `<div class="pay-grid">
<label class="field">Salary, for full-time jobs<div class="row"><span>$</span><input type="number" id="pay" min="0" step="1000" value="${st.want.payFloor || ''}" placeholder="85000"><span class="muted">a year</span></div></label>
<label class="field">Hourly rate, for contract work<div class="row"><span>$</span><input type="number" id="hourly" min="0" step="1" value="${st.want.hourlyFloor || ''}" placeholder="55"><span class="muted">an hour</span></div></label></div>
<div class="card tight stack-s"><b>When an application asks your salary expectations, we’ll say:</b>
<label class="radio"><input type="radio" name="sal" value="pkg" ${pick === 'pkg' ? 'checked' : ''}><span>“${esc(pkg)}” <span class="tag good">Recommended</span></span></label>
<label class="radio"><input type="radio" name="sal" value="range" ${pick === 'range' ? 'checked' : ''}><span id="rangetext">${range ? `“${esc(range)}”` : 'A range a little above your lowest number'}</span></label>
<label class="radio"><input type="radio" name="sal" value="own" ${pick === 'own' ? 'checked' : ''}>Something else</label>
<input type="text" id="salown" value="${pick === 'own' ? esc(cur) : ''}" placeholder="Write your answer" class="${pick === 'own' ? '' : 'hidden'}">
<p class="tiny muted">Naming a number first usually costs you money. Most recruiters are fine with “it depends on the full package.”</p></div>`; },
    mount(el) {
      const own = el.querySelector('#salown');
      el.querySelectorAll('input[name=sal]').forEach((r) => (r.onchange = () => own.classList.toggle('hidden', r.value !== 'own' || !r.checked)));
      el.querySelector('#pay').oninput = (e) => { const f = Number(e.target.value); el.querySelector('#rangetext').textContent = f ? `“$${Math.round(f * 1.1 / 1000)}k to $${Math.round(f * 1.3 / 1000)}k, depending on the full package”` : 'A range a little above your lowest number'; };
    },
    async next(el) {
      const payFloor = Number(el.querySelector('#pay').value) || null, hourlyFloor = Number(el.querySelector('#hourly').value) || null;
      await call('want.save', { payFloor, hourlyFloor });
      const pick = el.querySelector('input[name=sal]:checked')?.value || 'pkg';
      const answer = pick === 'own' ? el.querySelector('#salown').value.trim() : pick === 'range' && payFloor ? `$${Math.round(payFloor * 1.1 / 1000)}k to $${Math.round(payFloor * 1.3 / 1000)}k, depending on the full package` : 'I’m flexible, and happy to talk about pay once I know more about the role and the full package.';
      if (pick === 'own' && !answer) { toast('Write your answer, or pick one of the others.', true); return false; }
      await call('answers.save', { key: 'salary', question: 'What are your salary expectations?', answer });
    } },

  { id: 'where', ask: 'Where and how do you want to work?', help: 'Pick all that work for you.',
    body: (st) => { const types = st.want.jobType || []; const w = st.want.where || []; const hybrid = (w.find((x) => /hybrid|on-?site near/i.test(x)) || '').replace(/^(hybrid|on-?site)\s*near\s*/i, ''); return `<b class="small">What kind of work</b><div class="row">${['Full-time', 'Contract', 'Part-time'].map((t) => chip(t, types.includes(t), `data-t="${t}"`)).join('')}</div><b class="small">Where</b><div class="row">${chip('Remote', w.includes('Remote'), 'data-w="Remote"')}${chip('Hybrid', w.some((x) => /hybrid/i.test(x)), 'data-w="Hybrid"')}${chip('On-site', w.some((x) => /on-?site/i.test(x)), 'data-w="On-site"')}</div><label class="field ${w.some((x) => /hybrid|on-?site/i.test(x)) ? '' : 'hidden'}" id="citybox">For hybrid or on-site, near which city?<input type="text" id="city" value="${esc(hybrid)}" placeholder="e.g. Portland, OR"></label>`; },
    mount(el) {
      const sync = () => el.querySelector('#citybox').classList.toggle('hidden', !['Hybrid', 'On-site'].some((k) => el.querySelector(`[data-w="${k}"]`).getAttribute('aria-pressed') === 'true'));
      el.querySelectorAll('[data-w], [data-t]').forEach((c) => (c.onclick = () => { c.setAttribute('aria-pressed', c.getAttribute('aria-pressed') === 'true' ? 'false' : 'true'); sync(); }));
    },
    next(el) {
      const on_ = (k) => el.querySelector(`[data-w="${k}"]`).getAttribute('aria-pressed') === 'true';
      const city = el.querySelector('#city').value.trim();
      if (!on_('Remote') && !on_('Hybrid') && !on_('On-site')) { toast('Pick at least one.', true); return false; }
      if ((on_('Hybrid') || on_('On-site')) && !city) { toast('Add the city for hybrid or on-site jobs.', true); return false; }
      const where = [...(on_('Remote') ? ['Remote'] : []), ...(on_('Hybrid') ? [`Hybrid near ${city}`] : []), ...(on_('On-site') ? [`On-site near ${city}`] : [])];
      return call('want.save', { where, jobType: [...el.querySelectorAll('[data-t][aria-pressed=true]')].map((c) => c.dataset.t) });
    } },

  // Not asked in setup (default: the past 2 weeks); changed in Profile.

  { id: 'recent', when: () => false, ask: 'How recent should jobs be?', help: 'Fresh postings get more attention from employers, and older ones are often already filled or closed. Jobs that don’t show a date always show up.',
    body: (st) => { const v = st.want.maxAgeDays ?? 14; return `<div class="row">${[[3, 'Past 3 days'], [7, 'Past week'], [14, 'Past 2 weeks'], [30, 'Past month'], [0, 'Any time']].map(([n, l]) => radio('age', String(n), l, Number(v) === n)).join('')}</div>`; },
    next: (el) => call('want.save', { maxAgeDays: Number(el.querySelector('input[name=age]:checked')?.value ?? 14) }) },

  { id: 'relocate', ask: 'Relocation', help: 'Are you open to moving for a job? Applications often ask, and we’ll answer the same way every time.',
    body: (st, ui) => `<div class="row">${['Yes', 'No'].map((o) => radio('rel', o, o, String(ui.answers.relocate || '').split(':')[0] === o || (o === 'Yes' && /^(Possibly|Open to it)/.test(ui.answers.relocate || '')))).join('')}</div><label class="field" id="citiesbox">Which cities or regions?<input type="text" id="cities" value="${esc(ui.answers.relocateCities)}" placeholder="e.g. Seattle, Denver, anywhere on the West Coast"></label>`,
    mount(el) { const box = el.querySelector('#citiesbox'); const sync = () => box.classList.toggle('hidden', !['Yes'].includes(el.querySelector('input[name=rel]:checked')?.value)); el.querySelectorAll('input[name=rel]').forEach((r) => (r.onchange = sync)); sync(); },
    async next(el) {
      const v = el.querySelector('input[name=rel]:checked')?.value; if (!v) { toast('Pick one.', true); return false; }
      const cities = el.querySelector('#cities').value.trim();
      await call('answers.save', { key: 'relocate', question: 'Are you willing to relocate?', answer: v === 'No' ? 'No' : cities ? `${v}: ${cities}` : v });
      await call('answers.save', { key: 'relocateCities', question: 'Where would you relocate?', answer: v === 'No' ? '' : cities });
    } },

  { id: 'start', when: () => false, ask: 'Estimated earliest start date', help: 'We’ll use this on applications that ask.',
    body: (st, ui) => `<div class="row">${['Right away', 'With 2 weeks’ notice', 'In about a month'].map((o) => radio('start', o, o, ui.answers.start === o)).join('')}<label class="radio"><input type="radio" name="start" value="date" ${ui.answers.start && !['Right away', 'With 2 weeks’ notice', 'In about a month'].includes(ui.answers.start) ? 'checked' : ''}>A specific date</label></div><input type="date" id="sdate" style="max-width:220px">`,
    async next(el) { let v = el.querySelector('input[name=start]:checked')?.value; if (!v) { toast('Pick one.', true); return false; } if (v === 'date') { const d = el.querySelector('#sdate').value; if (!d) { toast('Pick the date.', true); return false; } v = new Date(d + 'T12:00').toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }); } await call('answers.save', { key: 'start', question: 'Estimated earliest start date', answer: v }); } },

  { id: 'never', when: () => false, ask: 'Anything you never want to see?', help: 'Jobs with these get hidden. You can change this any time.', skip: 'Nothing comes to mind',
    body: (st) => { const all = [...new Set(['Sales targets', 'Night or weekend shifts', 'Relocation', 'Unpaid trial work', 'On-call', ...(st.want.dealBreakers || [])])]; return `<div class="row">${all.map((d) => chip(d, (st.want.dealBreakers || []).includes(d), `data-d="${esc(d)}"`)).join('')}</div><input type="text" id="deal" placeholder="Add your own, press Enter" style="max-width:320px">`; },
    mount(el) { el.querySelectorAll('[data-d]').forEach((c) => (c.onclick = () => c.setAttribute('aria-pressed', c.getAttribute('aria-pressed') === 'true' ? 'false' : 'true'))); const d = el.querySelector('#deal'); d.onkeydown = (e) => { if (e.key === 'Enter' && d.value.trim()) { const c = document.createElement('button'); c.type = 'button'; c.className = 'chip'; c.dataset.d = d.value.trim(); c.textContent = d.value.trim(); c.setAttribute('aria-pressed', 'true'); c.onclick = () => c.setAttribute('aria-pressed', c.getAttribute('aria-pressed') === 'true' ? 'false' : 'true'); d.previousElementSibling.append(c); d.value = ''; } }; },
    next: (el) => call('want.save', { dealBreakers: [...el.querySelectorAll('[data-d][aria-pressed=true]')].map((c) => c.dataset.d) }) },

  { id: 'sweetspot', when: () => false, ask: 'Let’s pick the job titles that fit.', help: 'From your resumes and the jobs you added. Keep the ones that sound right, and add your own.', enter: () => call('builder.analyze'),
    body: (st) => `${st.want.summary ? `<p class="muted">${esc(st.want.summary)}</p>` : ''}
<b class="small">Job titles we’ll look for</b><div class="row">${st.want.titles.map((t) => `<button class="chip" aria-pressed="true" data-act="deltitle" data-t="${esc(t)}">${esc(t)} ×</button>`).join('')}<input type="text" id="title" placeholder="Add a title, press Enter" style="width:240px"></div>
${(st.want.suggestedTitles || []).filter((x) => x.accepted == null).length ? `<b class="small">These might fit too. Keep them?</b><div class="row">${st.want.suggestedTitles.filter((x) => x.accepted == null).map((x) => `<span class="chip suggest">${esc(x.title)} <button class="btn small" data-act="sugg" data-t="${esc(x.title)}" data-v="1" style="color:var(--good)">Yes</button><button class="btn small" data-act="sugg" data-t="${esc(x.title)}" data-v="0">No</button></span>`).join('')}</div>` : ''}`,
    mount(el, st, ui) {
      const t = el.querySelector('#title'); t.onkeydown = async (e) => { if (e.key === 'Enter' && t.value.trim()) { await call('want.save', { titles: [...st.want.titles, t.value.trim()] }); ui.repaint(); } };
      on(el, {
        deltitle: async (b) => { await call('want.save', { titles: st.want.titles.filter((x) => x !== b.dataset.t) }); ui.repaint(); },
        sugg: async (b) => { const sug = st.want.suggestedTitles.map((x) => (x.title === b.dataset.t ? { ...x, accepted: b.dataset.v === '1' } : x)); await call('want.save', { suggestedTitles: sug, ...(b.dataset.v === '1' ? { titles: [...st.want.titles, b.dataset.t] } : {}) }); ui.repaint(); },
      });
    },
    next(el, st) { if (!st.want.titles.length) { toast('Keep at least one job title.', true); return false; } } },

  { id: 'rate', ask: 'Let’s find your fit.', help: 'These are real jobs, open today, found with your answers. Say yes or no to each. Every answer teaches us which titles and kinds of work fit you, before your first morning batch.', custom: true },

  { id: 'writing', ask: 'Let’s build your writing voice.', help: 'We want everything we write to sound like you on a good day. Share a few things you wrote in your own words: a long email to a friend, a LinkedIn post, a note to a coworker. Casual is good. That’s where your voice lives. We only use it to learn how you write.',
    body: (st) => {
      const mine = st.voice.samples.filter((x) => x.kind !== 'letter');
      // "I don't have writing samples": show only the dials, with a way back.
      if (!mine.length && writingDials) return `<div class="card tight stack" id="wdials"><h3>Let’s set your voice by hand</h3><p class="small muted">Slide each one to where you naturally land. You can fine-tune it any time in Profile.</p>${VOICE_DIALS.map(([k, l, r]) => `<div class="dial"><span class="l">${l}</span><input type="range" min="0" max="4" step="1" value="${st.voice.dials?.[k] ?? 2}" data-dial="${k}" aria-label="${l} to ${r}"><span>${r}</span></div>`).join('')}</div>
<div class="row"><button class="btn" data-act="nosamples">Actually, I have something I wrote</button></div>`;
      const open = Math.max(mine.length ? 0 : 1, 0) + writingExtra;
      const words = (t) => String(t || '').split(/\s+/).filter(Boolean).length;
      return `<div class="row"><b>${mine.length} added</b><span class="small muted">${mine.length >= 3 ? 'Lovely. Add more if you like.' : '3 is the sweet spot. Add as many as you like; the more we read, the more it sounds like you.'}</span></div>
${mine.length < 3 ? aiTip('samples', 'Don’t feel like digging?', 'ask it to find a few things you wrote, then paste them here.') : ''}
${mine.length ? `<div class="list">${mine.map((x, i) => `<div class="item"><b>${i + 1}</b>${tag('Your writing', 'info')}<div class="grow"><div>${esc(x.name)}</div><div class="small muted">${words(x.text) || x.words || 0} words</div></div><button class="btn small" data-act="rmw" data-id="${x.id}">Remove</button></div>`).join('')}</div>` : ''}
${Array.from({ length: open }, (_, i) => `<div data-wslot>${pasteSlot({ text: 'w-text', file: 'w-file', placeholder: (mine.length + i) ? 'Paste another thing you wrote' : 'Paste something you wrote: an email, a post, a note', accept: '.pdf,.docx,.txt,.md,.png,.jpg,.jpeg', kinds: 'PDF, Word, text or a screenshot', min: 84, status: '<p class="small w-status" role="status" aria-live="polite"></p>' })}</div>`).join('')}
<div class="row"><button class="btn" data-act="morew">+ Add ${mine.length || open ? 'another' : 'a sample'}</button>${mine.length ? '' : '<button class="btn" data-act="nosamples">I don’t have writing samples</button>'}</div>`;
    },
    mount(el, st, ui) {
      const save = async (card) => {
        const t = card.querySelector('.w-text').value.trim();
        if (!t || card.dataset.busy) return false;
        card.dataset.busy = '1'; card.querySelector('.w-status').textContent = 'Saving…';
        try { await call('voice.addSample', { text: t, name: `${t.split(/\s+/).slice(0, 6).join(' ')}…` }); writingExtra = Math.max(writingExtra - 1, 0); return true; }
        finally { delete card.dataset.busy; }
      };
      el.querySelectorAll('[data-wslot]').forEach((card) => {
        card.querySelector('.w-text').addEventListener('change', async () => { if (await save(card)) ui.repaint(); });
        card.querySelector('.w-file').onchange = async (e) => { const [file] = await readFiles(e.target.files); try { card.querySelector('.w-status').textContent = 'Reading it…'; await call('voice.addFile', { file }); writingExtra = Math.max(writingExtra - 1, 0); ui.repaint(); } catch (ex) { card.querySelector('.w-status').textContent = ''; toast(ex.message, true); } };
      });
      el.querySelectorAll('[data-dial]').forEach((r) => (r.onchange = () => call('voice.save', { dials: { [r.dataset.dial]: Number(r.value) } })));
      el.__saveWriting = async () => { for (const card of el.querySelectorAll('[data-wslot]')) await save(card); };
      on(el, {
        morew: () => { writingExtra += 1; ui.repaint(); },
        nosamples: () => { writingDials = !writingDials; ui.repaint(); },
        rmw: async (b) => { await call('voice.removeSample', { id: b.dataset.id }); ui.repaint(); },
      });
    },
    async next(el, st) {
      await el.__saveWriting?.();
      const has = st.voice.samples.some((x) => x.kind !== 'letter') || [...el.querySelectorAll('.w-text')].some((t) => t.value.trim());
      if (!has && !writingDials) { toast('Add something you wrote, or press “I don’t have writing samples” to set your voice by hand.', true); return false; }
      if (!has) await call('voice.save', { dials: Object.fromEntries([...el.querySelectorAll('[data-dial]')].map((r) => [r.dataset.dial, Number(r.value)])) });
      writingExtra = 0;
    } },

  { id: 'letters', ask: 'Add a few cover letters you’re proud of.', help: 'We’ll learn how you open, how you talk about your work and how you tell a story, so the letters we write sound like yours.', skip: 'I don’t have any',
    body: (st) => {
      const ls = st.voice.samples.filter((x) => x.kind === 'letter');
      const open = Math.max(2 - ls.length, 0) + letterExtra;
      return `${ls.length < 2 ? aiTip('letters', 'Can’t find them?', 'ask it to dig up cover letters you’ve sent, then paste them here.') : ''}
${ls.length ? `<div class="list">${ls.map((x, i) => `<div class="item"><b>${i + 1}</b>${tag('Cover letter', 'info')}<div class="grow"><div>${esc(x.name)}</div><div class="small muted">${String(x.text || '').split(/\s+/).filter(Boolean).length || x.words || 0} words</div></div><button class="btn small" data-act="rml" data-id="${x.id}">Remove</button></div>`).join('')}</div>` : ''}
${Array.from({ length: open }, (_, i) => `<div data-lslot>${pasteSlot({ text: 'l-text', file: 'l-file', placeholder: (ls.length + i) ? 'Paste another cover letter' : 'Paste a cover letter, from the greeting to your sign-off', accept: '.pdf,.docx,.txt,.md', kinds: 'PDF, Word or text', min: 96 })}</div>`).join('')}
<div class="row"><button class="btn" data-act="morel">+ Add another cover letter</button></div>`;
    },
    mount(el, st, ui) {
      el.querySelectorAll('.l-file').forEach((f) => (f.onchange = async (e) => { const [file] = await readFiles(e.target.files); try { await call('voice.addFile', { file, kind: 'letter' }); ui.repaint(); } catch (ex) { toast(ex.message, true); } }));
      on(el, {
        morel: (b) => act(b, async () => {
          // Keep anything already pasted before adding a slot.
          for (const t of [...el.querySelectorAll('.l-text')].map((x) => x.value.trim()).filter(Boolean)) await call('voice.addSample', { text: t, name: `Cover letter (${t.split(/\s+/).slice(0, 5).join(' ')}…)`, kind: 'letter' });
          letterExtra = 1; ui.repaint();
        }),
        rml: async (b) => { await call('voice.removeSample', { id: b.dataset.id }); ui.repaint(); },
      });
    },
    // Continue saves every slot that has a letter in it.
    async next(el) {
      for (const t of [...el.querySelectorAll('.l-text')].map((x) => x.value.trim()).filter(Boolean)) {
        await call('voice.addSample', { text: t, name: `Cover letter (${t.split(/\s+/).slice(0, 5).join(' ')}…)`, kind: 'letter' });
      }
      letterExtra = 0;
    } },

  // Your look, at the end: your real resume, in your own design or one of ours (2026-12-19).
  // Setup no longer asks for a design (Emily, December 19): we use their newest resume's, on the next step.
  { id: 'keep', when: () => false, ask: 'Pick a look for your resumes.', help: 'Keep the design you already use, or try one of ours. Your cover letters will match. Next, we’ll show it working on a real job.',
    body: () => '<div id="looks" class="stack">' + working('Getting your designs…') + '</div>',
    async mount(el) {
      const box = el.querySelector('#looks');
      const [{ looks, chosen, keep }, designs] = await Promise.all([call('design.looks'), call('own.designs').catch(() => [])]);
      const byId = Object.fromEntries(looks.map((l) => [l.id, l]));
      // Your own look comes first, unless you already chose one of ours.
      let pick = designs.length && keep !== false ? `own:${designs[0].id}` : chosen && byId[chosen] ? `look:${chosen}` : `look:${looks[0].id}`;
      const showAll = pick.startsWith('look:') && looks.findIndex((l) => `look:${l.id}` === pick) > 3;
      const ownCard = (x) => `<button type="button" class="look look-thumb" data-pick="own:${x.id}" aria-pressed="false"><span class="sheet-wrap"><span class="dz-mini own-thumb" data-thumb="${x.id}"></span></span><b>Your design</b><span class="tiny muted">${x.count > 1 ? `In ${x.count} of your resumes` : 'From your resume'}</span></button>`;
      const ourCard = (l, i) => `<button type="button" class="look look-thumb${i > 3 ? ' look-more' : ''}" data-pick="look:${l.id}" aria-pressed="false"${i > 3 && !showAll ? ' hidden' : ''}><span class="sheet-wrap"><span class="dz-mini"><iframe tabindex="-1" title="" scrolling="no" data-doc="${l.id}"></iframe></span></span><b>${esc(l.label)}</b><span class="tiny muted">${esc(l.note)}</span></button>`;
      box.innerHTML = `${designs.length ? `<section class="stack-s"><h3>Yours</h3><div class="look-grid look-grid-4">${designs.map(ownCard).join('')}</div></section>` : ''}
<section class="stack-s"><h3>${designs.length ? 'Ours' : 'Our designs'}</h3><div class="look-grid look-grid-4">${looks.map(ourCard).join('')}</div>${looks.length > 4 ? `<button type="button" class="btn small link" data-more ${showAll ? 'hidden' : ''}>See all ${looks.length}</button>` : ''}</section>`;
      box.querySelectorAll('[data-doc]').forEach((f) => { f.srcdoc = byId[f.dataset.doc].resume; });
      const fit = () => box.querySelectorAll('.dz-mini').forEach((m) => m.style.setProperty('--mini-scale', String(m.clientWidth / 816)));
      designs.forEach(async (x) => {
        const t = await call('own.thumb', { id: x.id }).catch(() => null); const slot = box.querySelector(`[data-thumb="${x.id}"]`);
        if (!t || !slot) { if (slot) slot.innerHTML = '<span class="tiny" style="display:block;padding:12px;color:var(--plum)">Word file</span>'; return; }
        try { slot.append(t.mime === 'application/pdf' ? await pdfFirstPage(t.base64, slot.clientWidth * 2) : Object.assign(new Image(), { src: `data:${t.mime};base64,${t.base64}`, alt: '' })); } catch { slot.innerHTML = '<span class="tiny" style="display:block;padding:12px;color:var(--plum)">No preview</span>'; }
      });
      const label = () => box.querySelectorAll('[data-pick]').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.pick === pick)));
      box.querySelectorAll('[data-pick]').forEach((b) => (b.onclick = () => { pick = b.dataset.pick; label(); }));
      box.querySelector('[data-more]')?.addEventListener('click', (e) => { box.querySelectorAll('.look-more').forEach((x) => { x.hidden = false; }); e.currentTarget.hidden = true; fit(); });
      label(); fit(); window.addEventListener('resize', fit, { passive: true });
      el.__pick = () => pick;
    },
    async next(el) {
      const pick = el.__pick?.();
      if (!pick) { toast('Pick a look. You can change it any time.', true); return false; }
      const [kind, id] = pick.split(':');
      if (kind === 'look') { await call('own.choose', { keep: false }); await call('design.applyPreset', { id }); return; }
      await call('own.choose', { keep: true });
      const cur = await call('own.get');
      if (cur.own?.template && cur.own.from?.id === id) return; // already rebuilt
      await call('own.start', { id });
      // Rebuild their design now; the sample on the next step waits for it.
      ownBuilding = call('own.build').then(() => call('own.use', { on: true })).catch(() => {});
    } },

  // ----- Your resume (Emily, December 20): pick your design (only if there are several) → your resume, with a peek at the editor → try one of ours → your resume for a real job.
  { id: 'pickown', when: (st) => (st.ownDesignCount || 0) > 1, ask: 'Pick your design.', help: 'We found a few different designs in your resumes. We picked the one from your newest resume; choose an older one if you like it better.',
    body: () => '<div id="pickown" class="stack">' + working('Getting your designs…') + '</div>',
    async mount(el) {
      const box = el.querySelector('#pickown');
      const designs = await call('own.designs').catch(() => []);
      const cur = await call('own.get').catch(() => ({}));
      let pick = designs.some((x) => x.id === cur.own?.from?.id) ? cur.own.from.id : designs[0]?.id;
      box.innerHTML = `<div class="look-grid look-grid-4">${designs.map((x, i) => `<button type="button" class="look look-thumb" data-pick="${x.id}" aria-pressed="false"><span class="sheet-wrap"><span class="dz-mini own-thumb" data-thumb="${x.id}"></span></span><b>${i === 0 ? 'Your newest' : 'An older one'}</b><span class="tiny muted">${esc(x.name)}${x.count > 1 ? ` · in ${x.count} resumes` : ''}</span></button>`).join('')}</div>`;
      designs.forEach(async (x) => {
        const t = await call('own.thumb', { id: x.id }).catch(() => null); const slot = box.querySelector(`[data-thumb="${x.id}"]`);
        if (!t || !slot) { if (slot) slot.innerHTML = '<span class="tiny" style="display:block;padding:12px;color:var(--plum)">Word file</span>'; return; }
        try { slot.append(t.mime === 'application/pdf' ? await pdfFirstPage(t.base64, slot.clientWidth * 2) : Object.assign(new Image(), { src: `data:${t.mime};base64,${t.base64}`, alt: '' })); } catch { slot.innerHTML = '<span class="tiny" style="display:block;padding:12px;color:var(--plum)">No preview</span>'; }
      });
      const mark = () => box.querySelectorAll('[data-pick]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.pick === pick)));
      box.querySelectorAll('[data-pick]').forEach((b) => (b.onclick = () => { pick = b.dataset.pick; mark(); }));
      mark(); el.__pick = () => pick;
    },
    async next(el) {
      const id = el.__pick?.(); if (!id) return;
      await call('own.choose', { keep: true });
      const cur = await call('own.get');
      if (cur.own?.template && cur.own.from?.id === id) return;
      await call('own.start', { id });
      ownBuilding = call('own.build').then(() => call('own.use', { on: true })).catch(() => {});
    } },

  { id: 'yourlook', ask: 'Here’s your resume.', help: 'Your words from the bullet vault, in your design. Each job gets its own version, with the results that fit it best.',
    body: () => '<div id="yourlook" class="stack">' + working('Rebuilding your design…') + '</div>',
    async mount(el) {
      const box = el.querySelector('#yourlook');
      let look = null;
      if (ownBuilding) { await ownBuilding; ownBuilding = null; }
      look = await call('own.autoPick').catch(() => null);
      const own = look?.kind === 'own';
      const r = own ? await call('own.preview', { sample: false }).catch(() => ({ html: '' })) : await call('design.preview').catch(() => ({ html: '' }));
      box.innerHTML = `<aside class="editor-peek" aria-label="A peek at the resume editor">
  <div class="peek-copy"><b>Make it yours, any time</b>
  <p class="small">Inside the app there’s a full editor in Profile, Resume design. Change fonts, colors, spacing and which sections show, and watch your resume update as you go.</p>
  ${look?.fallback ? `<p class="small">We couldn’t rebuild your resume’s design, so this is our ${esc(look.label)} design for now.</p>` : ''}</div>
  <div class="peek" aria-hidden="true">
    <div class="peek-row"><span>Font</span><span class="peek-font"><i>Inter</i><i>Lora</i><i>Work Sans</i></span></div>
    <div class="peek-row"><span>Accent</span><span class="peek-dots"><i></i><i></i><i></i><i></i></span></div>
    <div class="peek-row"><span>Spacing</span><span class="peek-slider"><i></i></span></div>
    <div class="peek-row"><span>Sections</span><span class="peek-checks"><i></i><i></i><i></i></span></div>
  </div>
</aside>
<div class="sample-sheet" id="ylsheet"><iframe title="Your resume"></iframe></div>`;
      const f = box.querySelector('iframe'), sheet = box.querySelector('#ylsheet');
      const size = () => { let h = 1056; try { h = Math.max(f.contentDocument.documentElement.scrollHeight, 1056); } catch { /* one page */ } const k = Math.min(1, sheet.clientWidth / 816); f.style.height = h + 'px'; f.style.transform = `scale(${k})`; sheet.style.height = Math.ceil(h * k) + 'px'; };
      f.onload = size; window.addEventListener('resize', size, { passive: true });
      f.srcdoc = r.html || '<p style="font:16px sans-serif;padding:40px">Your resume will show here once your bullet vault is built.</p>';
    } },

  { id: 'tryours', ask: 'Want to try one of our designs?', help: 'Tap one to see your resume in it. Or keep yours; you can switch any time in the app.', skip: 'Keep my design',
    body: () => '<div id="tryours" class="stack">' + working('Putting your resume in our designs…') + '</div>',
    async mount(el) {
      const box = el.querySelector('#tryours');
      const { looks } = await call('design.looks');
      let pick = null;
      box.innerHTML = `<div class="look-grid look-grid-4">${looks.map((l) => `<button type="button" class="look look-thumb" data-pick="${l.id}" aria-pressed="false"><span class="sheet-wrap"><span class="dz-mini"><iframe tabindex="-1" title="" scrolling="no" data-doc="${l.id}"></iframe></span></span><b>${esc(l.label)}</b><span class="tiny muted">${esc(l.note)}</span></button>`).join('')}</div>
<div id="trybig" hidden><div class="sample-sheet"><iframe title="Your resume in this design"></iframe></div></div>`;
      const byId = Object.fromEntries(looks.map((l) => [l.id, l]));
      box.querySelectorAll('[data-doc]').forEach((fr) => { fr.srcdoc = byId[fr.dataset.doc].resume; });
      const fit = () => box.querySelectorAll('.dz-mini').forEach((m) => m.style.setProperty('--mini-scale', String(m.clientWidth / 816)));
      fit(); window.addEventListener('resize', fit, { passive: true });
      const big = box.querySelector('#trybig'), bf = big.querySelector('iframe'), sheet = big.querySelector('.sample-sheet');
      const size = () => { let h = 1056; try { h = Math.max(bf.contentDocument.documentElement.scrollHeight, 1056); } catch { /* one page */ } const k = Math.min(1, sheet.clientWidth / 816); bf.style.height = h + 'px'; bf.style.transform = `scale(${k})`; sheet.style.height = Math.ceil(h * k) + 'px'; };
      bf.onload = size; window.addEventListener('resize', size, { passive: true });
      box.querySelectorAll('[data-pick]').forEach((b) => (b.onclick = () => {
        pick = pick === b.dataset.pick ? null : b.dataset.pick;
        box.querySelectorAll('[data-pick]').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.pick === pick)));
        big.hidden = !pick; if (pick) { bf.srcdoc = byId[pick].resume; }
      }));
      el.__pick = () => pick;
    },
    async next(el) {
      const id = el.__pick?.();
      if (!id) return; // no pick: keep their design
      await call('own.choose', { keep: false }); await call('design.applyPreset', { id });
    } },

  { id: 'sample', ask: 'Let’s see it work.', help: 'Pick one of the jobs you added and we’ll make your resume for it. Every line comes from your bullet vault.', skip: 'Skip for now',
    body: (st) => '<div id="samplebox" class="stack">' + working('Getting your jobs…') + '</div>',
    async mount(el) {
      const box = el.querySelector('#samplebox');
      const want = await call('want.get');
      const jobs = (want.examples || []).filter((x) => x.text && (x.title || x.company));
      if (!jobs.length) { box.innerHTML = '<p class="muted">Once you’ve added a job with its description, we can show you a tailored resume here. You’ll see one for every job you apply to.</p>'; return; }
      // Their design: the newest resume's, rebuilt in the background while they pick a job.
      const looking = call('own.autoPick').catch(() => null);
      let pick = want.sample?.exampleId && jobs.some((j) => j.id === want.sample.exampleId) ? want.sample.exampleId : jobs[0].id;
      const kindLabel = { interviewed: 'Interviewed', reach: 'Dream job' };
      box.innerHTML = `<div class="sample-jobs" role="radiogroup" aria-label="Pick a job">${jobs.map((j) => `<button type="button" class="sample-job" role="radio" data-job="${j.id}" aria-checked="false"><b>${esc(j.title || 'Job')}</b><span>${esc(j.company || '')}</span>${kindLabel[j.kind] ? tag(kindLabel[j.kind], 'info') : ''}</button>`).join('')}</div>
<div class="row"><button type="button" class="btn primary" data-show>Tailor my resume</button></div>
<div id="sampleout"></div>`;
      const out = box.querySelector('#sampleout');
      const mark = () => box.querySelectorAll('[data-job]').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.job === pick)));
      box.querySelectorAll('[data-job]').forEach((b) => (b.onclick = () => { pick = b.dataset.job; mark(); }));
      const show = async (again) => {
        out.innerHTML = working('Tailoring your resume to this job…');
        try {
          out.innerHTML = working('Getting your design ready, then tailoring…');
          const look = await looking;
          out.innerHTML = working('Tailoring your resume to this job…');
          const r = await call('docs.sample', { exampleId: pick, again });
          const lookLine = !look ? 'Want a different look? Try our designs any time in Resume design.'
            : look.kind === 'own' ? `We used the design from your newest resume. Want ${look.others ? (look.others > 1 ? 'one of your other designs' : 'your other design') + ', or one of ours' : 'one of our designs instead'}? Switch any time in Resume design.`
            : look.fallback ? `We couldn’t rebuild your resume’s design, so this is our ${esc(look.label)} design. Try your own or any of ours in Resume design.`
            : `This is our ${esc(look.label)} design. Switch any time in Resume design.`;
          out.innerHTML = `<div class="sample-sheet"><iframe title="Your resume, tailored to ${esc(r.title || 'this job')}"></iframe></div>
<p class="small sample-cap">This is your resume for <b>${esc(r.title || 'this job')}</b>${r.company ? ` at ${esc(r.company)}` : ''}. You’ll get one like this, plus a cover letter, for every job you apply to.</p>`;
          const f = out.querySelector('iframe'), sheet = out.querySelector('.sample-sheet');
          // Show the whole resume at full length, scaled to fit the screen; the page scrolls, not the frame.
          const size = () => { let h = 1056; try { h = Math.max(f.contentDocument.documentElement.scrollHeight, 1056); } catch { /* keep a page */ } const k = Math.min(1, sheet.clientWidth / 816); f.style.height = h + 'px'; f.style.transform = `scale(${k})`; sheet.style.height = Math.ceil(h * k) + 'px'; };
          f.onload = size; window.addEventListener('resize', size, { passive: true });
          f.srcdoc = r.html;
        } catch (e) { out.innerHTML = `<div class="note alert" role="alert">${esc(e.message)}</div>`; }
      };
      box.querySelector('[data-show]').onclick = () => show(false);
      mark();
      if (want.sample?.exampleId === pick) show(false);
    } },

  { id: 'fonts', when: () => false, // fonts now sit on the rebuild screen, beside the preview (2026-12-19) ask: 'A font or two to check.', help: 'For any font we don’t have, we use the closest free one, shown below. Want your exact font? Open its steps and upload it, now or later in Profile, Resume design.', skip: 'Do this later',
    body: () => '<div id="fontsbox" class="stack"></div>', mount: (el) => fontsPanel(el.querySelector('#fontsbox')) },

  // Setup no longer shows the side-by-side rebuild; it lives in Profile, Resume design (2026-12-19).
  { id: 'design', when: () => false, ask: 'Here’s your design, rebuilt.', help: 'Your original is on the left, our rebuild on the right with the same words. Tell us anything that looks different and we’ll fix it.', custom: true },

  { id: 'connect', when: () => false, // Margo uses its built-in or server key; nobody connects Claude
    ask: 'Now let’s connect Claude.', help: 'Claude is what reads your files and writes for you. During testing, you use your own Claude API key. It takes about 3 minutes, and then we’ll read everything you’ve added.',
    body: () => `<div class="stack"><a href="https://console.anthropic.com/settings/keys" target="_blank" rel="noopener" class="btn secondary" style="align-self:flex-start">Sign in to Claude Console to get a key</a>
<ol class="small muted" style="margin:0;padding-left:20px"><li>Sign in, and add $5 of credit under Settings, Billing.</li><li>Press Create Key, name it Margo, and copy it.</li><li>Paste it here.</li></ol>
<input type="password" id="key" placeholder="sk-ant-…" autocomplete="off"><div class="note alert hidden" id="err" role="alert"></div></div>`,
    async next(el) { const err = el.querySelector('#err'); err.classList.add('hidden'); try { await call('settings.save', { claudeKey: el.querySelector('#key').value }); await call('settings.testKey'); toast('Claude is connected. Reading your files now.'); call('builder.prepareProfile').then(() => call('builder.prepareWants')).catch(() => {}); } catch (e) { err.textContent = e.message; err.classList.remove('hidden'); return false; } } },

  { id: 'done', ask: 'Your job search is built.', help: 'Every morning, we check for new jobs that fit and get your best matches ready to apply. Change any answer later in Profile.', custom: true },

];

// Setup sections, shown above each question (the bar shows overall progress).
const SECTIONS = [['Your background', ['welcome', 'resume', 'linkedin', 'found']], ['Jobs you want', ['interviewed', 'fit', 'reach']], ['Your answers', ['pay', 'where', 'relocate', 'start', 'never']], ['Your matches', ['rate']], ['Your writing voice', ['writing', 'letters', 'connect']], ['Your resume', ['keep', 'pickown', 'yourlook', 'tryours', 'sample', 'fonts', 'design']]];
const sectionOf = (qid) => { const i = SECTIONS.findIndex(([, ids]) => ids.includes(qid)); return i < 0 ? '' : SECTIONS[i][0]; };

export async function render(root, params, app) {
  document.body.classList.add('building');
  const [rawId] = params;
  const [qid, query = ''] = String(rawId || '').split('?');
  const back = /back=1/.test(location.hash);
  let st = await call('builder.status');
  let answers = await call('builder.answers');
  const dev = (await call('auth.status')).dev;
  const list = Q.filter((q) => !q.when || q.when(st) || q.id === qid);
  let idx = Math.max(0, list.findIndex((q) => q.id === qid));
  if (!qid) idx = Math.max(0, list.findIndex((q) => q.id === (app.overview.setup.at || list[0].id)));
  void query;

  const ui = {
    get answers() { return answers; },
    async repaint() { st = await call('builder.status'); answers = await call('builder.answers'); paint(); },
  };
  let dirty = false;
  // Leaving a question after typing: offer to save the answer first.
  const leave = (then) => {
    const q = list[idx];
    if (!dirty || !q.next) return then();
    modal(`<h2>Save your answer first?</h2><p class="muted">You changed this answer but didn’t press Continue.</p><div class="row"><button class="btn primary" data-save>Save and leave</button><button class="btn" data-close data-drop>Leave without saving</button><button class="btn link" data-close>Stay here</button></div>`, { onMount: (m, close) => {
      m.querySelector('[data-save]').onclick = async () => { const r = await q.next(root.querySelector('#qbody'), st, ui); if (r === false) { close(); return; } dirty = false; close(); then(); };
      m.querySelector('[data-drop]').addEventListener('click', () => { dirty = false; then(); });
    } });
  };
  const go = (i) => app.go(`#/build/${list[Math.min(list.length - 1, Math.max(0, i))].id}${back ? '?back=1' : ''}`);

  async function paint() {
    const q = list[idx];
    call('setup.go', { step: app.overview.setup.step, at: q.id }).catch(() => {});
    const pct = Math.round((idx / (list.length - 1)) * 100);
    root.innerHTML = `<div class="page setup-page" style="padding-top:32px">
<div class="stack-s"><div class="row between"><span class="eyebrow">${back ? 'Profile' : `${sectionOf(q.id)} · Step ${idx + 1} of ${list.length}`}${q.optional && !back ? ' · Optional' : ''}</span>${back ? '<a href="#/profile" class="small">Back to Profile</a>' : ''}</div>
<div style="height:8px;border-radius:999px;background:var(--line);overflow:hidden"><div style="height:100%;width:${pct}%;background:var(--spark-deep);border-radius:999px"></div></div></div>
<div><h1 style="margin-top:24px">${typeof q.ask === 'function' ? q.ask(st) : q.ask}</h1><p class="muted setup-help" style="font-size:18px;line-height:28px">${typeof q.help === 'function' ? q.help(st) : q.help}</p></div>
<div id="qbody" class="stack"></div>
<div class="foot" id="qfoot"></div>
${dev && !back ? `<div class="dev-skip">
  ${idx > 0 ? '<button type="button" class="btn link small" data-devprev>Back</button>' : ''}
  <button type="button" class="btn link small" data-devnext>Dev skip</button>
  <label class="tiny muted dev-jump">Jump to <select data-devjump>${list.map((x, i) => `<option value="${i}" ${i === idx ? 'selected' : ''}>${i + 1}. ${esc(String(typeof x.ask === 'function' ? x.ask(st) : x.ask).replace(/<[^>]+>/g, '').slice(0, 48))}</option>`).join('')}</select></label>
  <button type="button" class="btn link small" data-devall>Skip the rest of setup</button></div>` : ''}</div>`;
    root.querySelector('[data-devprev]')?.addEventListener('click', () => { dirty = false; go(idx - 1); });
    root.querySelector('[data-devjump]')?.addEventListener('change', (e) => { dirty = false; go(Number(e.target.value)); });
    root.querySelector('[data-devnext]')?.addEventListener('click', () => { dirty = false; if (idx >= list.length - 1) root.querySelector('[data-devall]').click(); else go(idx + 1); });
    root.querySelector('[data-devall]')?.addEventListener('click', async (e) => { await act(e.currentTarget, () => call('dev.finishSetup')); dirty = false; document.body.classList.remove('building'); await app.refresh(); app.go('#/journey'); });
    const body = root.querySelector('#qbody'), foot = root.querySelector('#qfoot');
    if (q.enter && !q._entered) {
      body.innerHTML = working('Almost there: finishing reading your files…') + '<span data-progress="builder" class="small muted"></span>';
      try { st = await q.enter(); q._entered = true; } catch (e) { body.innerHTML = `<div class="note alert">${esc(e.message)}</div>`; foot.innerHTML = navButtons(q, idx); return; }
    }
    if (q.id === 'rate') return rateScreen(body, foot);
    if (q.id === 'design' && st.keep) {
      root.querySelector('.page').classList.add('wide-body');
      foot.innerHTML = '';
      await compareView(body, { onSettled: () => { foot.innerHTML = `${idx > 0 && !back ? '<button class="btn" data-act="prev">Back</button>' : ''}<button class="btn primary big" data-act="next">Looks right</button><button class="btn link" data-act="usetpl" style="color:var(--ink-muted)">Pick one of our designs instead</button>`; } });
      return;
    }
    if (q.id === 'done') return doneScreen(body, foot);
    body.innerHTML = q.body(st, ui);
    foot.innerHTML = navButtons(q, idx);
    dirty = false;
    body.oninput = () => { dirty = true; };
    q.mount?.(body, st, ui);
    wireAiTips(body); wireDrops(body);
    body.querySelector('input:not([type=hidden]):not([type=file]), textarea')?.focus();
  }

  function navButtons(q, i) {
    return `${i > 0 && !back ? '<button class="btn" data-act="prev">Back</button>' : ''}<button class="btn primary big${q.id === 'welcome' ? ' welcome-next' : ''}" data-act="next" data-busy="${q.id === 'resume' ? 'Reading your resume…' : 'Saving…'}">${back ? 'Save' : esc(q.cta || 'Continue')}</button>${q.skip && !back ? `<button class="btn link" data-act="skip" style="color:var(--ink-muted)">${esc(q.skip)}</button>` : ''}<span data-progress="builder" class="small muted"></span>`;
  }

  on(root, {
    prev: () => leave(() => go(idx - 1)),
    skip: async () => { list[idx].leave?.(); app.go(`#/build/${await nextAfter(list[idx].id)}`); },
    later: () => leave(() => { document.body.classList.remove('building'); app.go('#/profile'); }),
    usetpl: async () => { await call('own.use', { on: false }); await call('own.choose', { keep: false }); dirty = false; app.go('#/build/keep'); },
    next: (b) => act(b, async () => {
      const q = list[idx];
      const r = q.next ? await q.next(root.querySelector('#qbody'), st, ui) : undefined;
      if (r === false) return;
      q.leave?.();
      if (back) { document.body.classList.remove('building'); app.go('#/profile'); return; }
      // Answers can add or remove questions (e.g. words that mean two things), so work out the next one fresh.
      app.go(`#/build/${await nextAfter(q.id)}`);
    }),
  });

  // ----- rating jobs, one at a time -----
  let pendingNo = null;
  async function rateScreen(body, foot) {
    body.innerHTML = working('Finding live jobs with your answers…') + '<span data-progress="builder" class="small muted"></span>';
    foot.innerHTML = '';
    let res = { found: 0 };
    try { await call('builder.analyze'); } catch { /* titles can still be added by hand */ }
    try { res = await call('builder.findJobs'); } catch (e) { toast(e.message, true); }
    // The titles we look for, learned from each yes and no; tweak them at the bottom.
    const titlesPanel = (w) => `<details class="card tight" ${w.titles.length ? '' : 'open'}><summary style="cursor:pointer"><b>Job titles we look for</b> <span class="small muted">${w.titles.length} · we add one each time you say yes</span></summary>
<div class="stack-s" style="margin-top:12px"><div class="row">${w.titles.map((t) => `<button class="chip" aria-pressed="true" data-act="deltitle" data-t="${esc(t)}" aria-label="Remove ${esc(t)}">${esc(t)} ×</button>`).join('')}<input type="text" id="title" placeholder="Add a title, press Enter" style="width:240px"></div>
${(w.suggestedTitles || []).filter((x) => x.accepted == null).length ? `<span class="small">These might fit too:</span><div class="row">${w.suggestedTitles.filter((x) => x.accepted == null).map((x) => `<span class="chip suggest">${esc(x.title)} <button class="btn small" data-act="sugg" data-t="${esc(x.title)}" data-v="1">Yes</button><button class="btn small" data-act="sugg" data-t="${esc(x.title)}" data-v="0">No</button></span>`).join('')}</div>` : ''}</div></details>`;
    const wireTitles = (w) => { const t = body.querySelector('#title'); if (t) t.onkeydown = async (e) => { if (e.key === 'Enter' && t.value.trim()) { await call('want.save', { titles: [...new Set([...w.titles, t.value.trim()])] }); draw(); } }; };
    const draw = async () => {
      const { jobs, learned } = await call('jobs.sample', { count: RATE_TARGET });
      const w = (await call('builder.status')).want;
      if (!jobs.length) {
        body.innerHTML = `<div class="note att">${res.noSites ? 'We need a company or two to watch.' : 'We didn’t find live jobs that match yet.'} Paste the careers page of a company you’d like to work for. Pages on Greenhouse, Lever, Ashby, SmartRecruiters or Workable work best.</div>
<div class="row"><input type="url" id="site" placeholder="e.g. jobs.lever.co/acme or acme.com/careers" style="flex:1 1 320px"><button class="btn secondary" data-act="addsite" data-busy="Checking…">Add and look</button></div>${titlesPanel(w)}`;
        wireTitles(w);
        foot.innerHTML = navButtons(list[idx], idx);
        on(body, { addsite: (b) => act(b, async () => { const r = await call('sites.add', { url: body.querySelector('#site').value.trim() }); if (r.kind !== 'board' && r.kind !== 'webpage') throw new Error(r.suggestion || 'We can’t read jobs from that site yet.'); res = await call('builder.findJobs'); draw(); }) });
        return;
      }
      const rated = jobs.filter((j) => j.rated);
      const j = jobs.find((x) => !x.rated);
      const bar = jobs.slice(0, RATE_TARGET).map((x) => `<span class="${x.rated || (x === j ? 'now' : '')}"></span>`).join('');
      body.innerHTML = `<div class="stack-s"><div class="row"><b>${rated.length} of ${Math.min(RATE_TARGET, jobs.length)} rated</b><span class="small muted">Every job here is open today.</span></div><div class="progress">${bar}</div></div>
${j ? `<section class="card featured"><div style="font-family:var(--display);font-size:22px;font-weight:700">${esc(j.title)}</div><div class="muted">${esc([j.company, j.location, j.pay, posted(j)].filter(Boolean).join(' · '))}</div>
<div><b>Why we picked it:</b> ${esc(j.why || (j.scoreReasons || []).join('; ').toLowerCase() || 'it matches your titles.')}</div>
${j.snippet ? `<p class="small muted">${esc(j.snippet)}…</p>` : ''}
${pendingNo === j.id ? `<b class="small">Why not? Pick any.</b><div class="row" id="reasons">${NO_REASONS.map((r) => chip(r, false, 'data-act="reason"')).join('')}</div><div class="row"><button class="btn primary" data-act="rate" data-id="${j.id}" data-v="no">Save</button><button class="btn" data-act="cancelno">Cancel</button></div>`
  : `<div class="row"><button class="btn primary" data-act="rate" data-id="${j.id}" data-v="yes">Yes, I’d apply</button><button class="btn secondary" data-act="rate" data-id="${j.id}" data-v="maybe">Maybe</button><button class="btn" data-act="no" data-id="${j.id}">No</button>${j.url ? `<a class="small" href="${esc(j.url)}" target="_blank" rel="noopener">Read the full post</a>` : ''}</div>`}</section>` : '<div class="note good">All rated. Nice work.</div>'}
${learned.length ? `<section class="card quiet tight"><b>What we’ve learned so far</b>${learned.map((t) => `<div class="small">✦ ${esc(t)}</div>`).join('')}</section>` : ''}
${titlesPanel(w)}`;
      wireTitles(w);
      foot.innerHTML = `${idx > 0 ? '<button class="btn" data-act="prev">Back</button>' : ''}<button class="btn ${!j || rated.length >= 5 ? 'primary big' : ''}" data-act="next">${!j || rated.length >= RATE_TARGET ? 'Continue' : rated.length >= 5 ? 'That’s enough for now' : 'Skip for now'}</button>`;
    };
    on(body, {
      no: (b) => { pendingNo = b.dataset.id; draw(); },
      deltitle: async (b) => { const w = (await call('builder.status')).want; await call('want.save', { titles: w.titles.filter((x) => x !== b.dataset.t) }); draw(); },
      sugg: async (b) => { const w = (await call('builder.status')).want; const sug = w.suggestedTitles.map((x) => (x.title === b.dataset.t ? { ...x, accepted: b.dataset.v === '1' } : x)); await call('want.save', { suggestedTitles: sug, ...(b.dataset.v === '1' ? { titles: [...new Set([...w.titles, b.dataset.t])] } : {}) }); draw(); },
      cancelno: () => { pendingNo = null; draw(); },
      reason: (b) => b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') === 'true' ? 'false' : 'true'),
      rate: async (b) => {
        const reasons = [...body.querySelectorAll('#reasons [aria-pressed=true]')].map((x) => x.textContent.replace(/^✓\s*/, ''));
        const r = await call('jobs.rate', { id: b.dataset.id, value: b.dataset.v, reasons });
        await call('jobs.markSetupRated', { id: b.dataset.id });
        pendingNo = null;
        if (r.addedTitle) toast(`Added “${r.addedTitle}” to the titles we look for.`);
        else if (r.newRules?.length) toast(`Learned: ${r.newRules[0].text}`);
        draw();
      },
    });
    draw();
  }

  async function doneScreen(body, foot) {
    await call('builder.complete');
    await app.refresh();
    const s = await call('settings.get');
    body.innerHTML = `<section class="card featured"><h2>Every morning at</h2><div class="row"><select id="hour" style="width:auto">${[5, 6, 7, 8, 9, 10].map((h) => `<option value="${h}" ${h === Number(s.morningHour) ? 'selected' : ''}>${h}:00 AM</option>`).join('')}</select><span class="muted">we’ll get your best</span><select id="count" style="width:auto">${[1, 2, 3, 5].map((n) => `<option ${n === Number(s.morningCount) ? 'selected' : ''}>${n}</option>`).join('')}</select><span class="muted">matches ready to apply.</span></div><p class="tiny muted">Margo needs to be open, even in the background.</p></section>`;
    body.querySelectorAll('select').forEach((x) => (x.onchange = () => call('settings.save', { morningHour: Number(body.querySelector('#hour').value), morningCount: Number(body.querySelector('#count').value) })));
    foot.innerHTML = `<button class="btn primary big" data-act="dash" data-busy="Getting your first matches ready…">See my matches</button><a class="btn" href="#/profile">See your choices in Profile</a>`;
    on(foot, { dash: (b) => act(b, async () => { document.body.classList.remove('building'); app.go('#/dashboard'); call('batch.run', { reason: 'setup' }).then(() => app.refresh()).catch(() => {}); }) });
  }

  await paint();
}

// The next question after this one that applies now (answers can add or remove questions).
async function nextAfter(id) {
  const fresh = await call('builder.status');
  const i = Q.findIndex((x) => x.id === id);
  return (Q.slice(i + 1).find((x) => !x.when || x.when(fresh)) || Q.at(-1)).id;
}

// ----- Profile, "Your choices": every answer from setup, grouped, each one changeable -----
export async function dashboard(root, app, { embedded = false } = {}) {
  document.body.classList.remove('building');
  const [st, answers, learning] = await Promise.all([call('builder.status'), call('builder.answers'), call('learning.get')]);
  const w = st.want, c = st.profile.contact || {};
  const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
  const none = '<span class="muted">Not answered yet</span>';
  const row = (label, value, href, action = 'Change') => `<div class="choice"><div class="choice-label">${label}</div><div class="choice-value">${value || none}</div>${href?.startsWith('edit:') ? `<button type="button" class="btn small" data-edit="${href.slice(5)}">${action}</button>` : href ? `<a class="btn small" href="${href}">${action}</a>` : '<span></span>'}</div>`;
  const jobs = (l) => (l.length ? l.map((x) => `<div>${esc(x.title || 'Job')}${x.company ? ` <span class="muted">· ${esc(x.company)}</span>` : ''}</div>`).join('') : '');
  const pills = (l) => `<div class="row">${l.map((t) => `<span class="pill">${esc(t)}</span>`).join('')}</div>`;
  const hosts = Object.entries(st.lookIn || {}).sort((a, b) => b[1] - a[1]);
  const watched = st.sites.filter((x) => x.kind === 'board' || x.kind === 'webpage').length;
  const section = (title, rows) => `<section class="choices"><h2>${title}</h2><div class="choice-list">${rows.join('')}</div></section>`;
  root.innerHTML = `<div class="${embedded ? 'stack' : 'page'}" style="gap:32px">
${st.done ? '' : '<div class="note att row between"><span>Setup isn’t finished yet.</span><a class="btn primary" href="#/build">Finish setup</a></div>'}
${section('About you', [
    `<div class="choice"><div class="choice-label">Contact details</div><div class="choice-value"><div class="contact-grid">${[['name', 'Full name'], ['headline', 'Headline (under your name)'], ['email', 'Email'], ['phone', 'Phone'], ['location', 'City and state'], ['linkedin', 'LinkedIn'], ['website', 'Portfolio or website']].map(([k, l]) => `<label class="field small">${l}<input type="text" data-contact="${k}" value="${esc(k === 'headline' && !('headline' in c) ? (st.profile.roles[0]?.title || '') : c[k] || '')}" placeholder="${{ linkedin: 'linkedin.com/in/…', website: 'yoursite.com', location: 'e.g. Portland, OR', headline: 'e.g. Content Strategist' }[k] || ''}"></label>`).join('')}</div><span class="tiny muted">Saved as you type. These go at the top of every resume and letter.</span></div><span></span></div>`,
    `<div class="choice"><div class="choice-label">Summary<div class="tiny muted" style="font-weight:400">The short paragraph at the top of your resume</div></div><div class="choice-value stack-s"><textarea id="summary" rows="4" placeholder="${st.hasKey ? 'Writing one from your experience…' : 'Two or three sentences about the work you do. Once Claude is connected, we’ll write one from your experience.'}">${esc(st.profile.summary || '')}</textarea><span class="tiny muted" id="sumnote">${st.profile.summary ? 'Written from your experience, in your voice. Edit it any way you like; it saves when you click away.' : ''}</span></div>${st.hasKey ? '<button type="button" class="btn small" data-act="rewrite" data-busy="Writing…">Write a new one</button>' : ''}</div>`,
    // Emily, December 20: "Change" only when both the link and the PDF are in; otherwise say what's missing.
    (() => { const hasPdf = st.materials.some((m) => m.kind === 'linkedin'); const act = c.linkedin && hasPdf ? 'Change' : c.linkedin ? 'Add PDF' : hasPdf ? 'Add link' : 'Add';
      return row('LinkedIn', `${c.linkedin ? esc(c.linkedin.replace(/^https?:\/\/(www\.)?/, '')) : '<span class="muted">No link yet</span>'}<div class="small muted">${hasPdf ? 'Profile PDF added' : 'No profile PDF yet'}</div>`, 'edit:linkedin', act); })(),
    row('Experience', `${st.profile.roles.length} ${st.profile.roles.length === 1 ? 'role' : 'roles'} · ${st.profile.skills.length} ${st.profile.skills.length === 1 ? 'skill' : 'skills'} · ${st.profile.years} ${st.profile.years === 1 ? 'year' : 'years'}${st.profile.checks ? ` · <a href="#/setup/3">${st.profile.checks} ${st.profile.checks === 1 ? 'thing' : 'things'} to check</a>` : ''}<div class="small muted">From ${st.materials.length} file${st.materials.length === 1 ? '' : 's'}. <a href="#/documents">Add more in Documents</a></div>`, '#/setup/3', 'Edit'),
    row('Writing voice', st.voice.samples.length ? `${st.voice.samples.length} writing sample${st.voice.samples.length === 1 ? '' : 's'}` : 'Learned from your resumes', '#/profile/style', 'Open'),
    row('Resume design', st.keep && st.ownBuilt ? 'Your own design, rebuilt from your resume' : 'Template, fonts and length', '#/profile/design', 'Open'),
  ])}
${section('What you’re looking for', [
    row('Job titles', w.titles.length ? pills(w.titles) : '', 'edit:sweetspot'),
    row('What you’re aiming for', w.summary ? `<div class="clamp">${esc(w.summary)}</div>` : '', 'edit:sweetspot'),
    row('Where you’ve interviewed recently', st.interviewed.length ? st.interviewed.map((x) => `<div>${esc(x.title || 'Job')}${x.company ? ` <span class="muted">· ${esc(x.company)}</span>` : ''}${x.fromJourney ? ' <span class="tiny muted">from Journey</span>' : ''}</div>`).join('') : '', 'edit:interviewed'),
    row('Suit you', jobs(st.fit), 'edit:fit'),
    row('Aspirational job', jobs(st.reach), 'edit:reach'),
    row('How recent', (() => { const v = w.maxAgeDays ?? 14; return { 3: 'Posted in the past 3 days', 7: 'Posted in the past week', 14: 'Posted in the past 2 weeks', 30: 'Posted in the past month', 0: 'Any time' }[v] || `Past ${v} days`; })(), 'edit:recent'),
    row('Where and how', [...(w.jobType || []), ...(w.where || [])].map(esc).join(' · '), 'edit:where'),
    row('Lowest pay', [w.payFloor ? `$${Number(w.payFloor).toLocaleString()} a year` : '', w.hourlyFloor ? `$${w.hourlyFloor} an hour for contract work` : ''].filter(Boolean).join(' · '), 'edit:pay'),
    row('Never show me', (w.dealBreakers || []).length ? pills(w.dealBreakers) : '<span class="muted">Nothing</span>', 'edit:never'),
  ])}
${section('Answers for applications', [
    row('Salary expectations', esc(answers.salary), 'edit:pay'),
    row('Relocation', esc(answers.relocate), 'edit:relocate'),
    row('Estimated earliest start date', esc(answers.start), 'edit:start'),
  ])}
${section('How Margo works for you', [
    row('Where you look', (hosts.length ? hosts.map(([h, n]) => `${esc(h)} <span class="muted">(${n})</span>`).join(' · ') : '<span class="muted">Learned from the job links you add</span>') + `<div class="small muted">${watched} compan${watched === 1 ? 'y' : 'ies'} checked for new jobs every day</div>`, '#/setup/7'),
    row('What it’s learned', `${learning.summary.yes} yes · ${learning.summary.no} no · ${learning.summary.rules} rule${learning.summary.rules === 1 ? '' : 's'}`, '#/profile/vault', 'See'),
    row('Morning batch', `${st.schedule.on ? `Every day at ${st.schedule.hour}:00 AM, your best ${st.schedule.count} match${st.schedule.count === 1 ? '' : 'es'} made ready` : 'Turned off'}`, '#/profile/schedule'),
  ])}
</div>`;
  root.querySelectorAll('[data-contact]').forEach((i) => (i.onchange = () => (i.dataset.contact === 'linkedin' ? call('profile.setLinkedIn', { value: i.value }) : call('profile.setContact', { [i.dataset.contact]: i.value.trim() })).then(() => toast('Saved.'), (e) => toast(e.message, true))));
  const sum = root.querySelector('#summary');
  if (sum) {
    sum.onchange = () => call('profile.setSummary', { text: sum.value.trim() }).then(() => toast('Summary saved.'));
    const write = (replace) => call('profile.writeSummary', { replace }).then((t) => { sum.value = t; root.querySelector('#sumnote').textContent = 'Written from your experience, in your voice. Edit it any way you like; it saves when you click away.'; });
    (root.querySelector('[data-act=rewrite]') || {}).onclick = (e) => act(e.currentTarget, () => write(true), { done: 'New summary written.' });
    // First time: write one automatically from what they've added.
    if (!sum.value.trim() && st.hasKey && st.profile.roles.length) write(false).catch(() => {});
  }
  root.querySelectorAll('[data-edit]').forEach((b) => (b.onclick = () => editAnswer(b.dataset.edit, () => dashboard(root, app, { embedded }))));
  // Jobs added before titles were pulled out: fix them quietly, then redraw.
  if ([...st.interviewed, ...st.fit, ...st.reach].some((x) => !x.company || /^(job description|about the job|overview|job)$/i.test(String(x.title).trim()))) {
    call('want.fillMissing').then((n) => { if (n && root.isConnected) dashboard(root, app, { embedded }); }).catch(() => {});
  }
  void modal;
}

// Paste a link or text, or drop a file; shows what's been added for this kind of job.
// ----- The bullet vault, right after the resumes: settle, confirm, strengthen, edit -----
// The first page of a PDF as a picture, the same in every browser (browsers' own PDF viewers can't be sized to fit).
let pdfLib;
async function pdfFirstPage(base64, width) {
  pdfLib ||= await import(new URL('../vendor/pdfjs/pdf.min.mjs', import.meta.url).href).then((m) => { m.GlobalWorkerOptions.workerSrc = new URL('../vendor/pdfjs/pdf.worker.min.mjs', import.meta.url).href; return m; });
  const doc = await pdfLib.getDocument({ data: Uint8Array.from(atob(base64), (c) => c.charCodeAt(0)) }).promise;
  const page = await doc.getPage(1);
  const vp = page.getViewport({ scale: 1 }); const scale = Math.max(1, width / vp.width);
  const canvas = document.createElement('canvas'); const v = page.getViewport({ scale });
  canvas.width = v.width; canvas.height = v.height; canvas.style.width = '100%'; canvas.style.display = 'block';
  await page.render({ canvasContext: canvas.getContext('2d'), viewport: v }).promise;
  return canvas;
}
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
// "2021-06" reads as "Jun 2021"; "present" as "I still work there".
const niceDate = (v, field) => { if (!['start', 'end'].includes(field)) return v; if (/present|current|now/i.test(v)) return 'I still work there'; const m = String(v).match(/^(\d{4})-(\d{2})/); return m ? `${MONTHS[Number(m[2]) - 1]} ${m[1]}` : v; };
const askOf = (k) => (k.field === 'end' && k.company ? `When did you leave ${k.company}?` : k.field === 'start' && k.company ? `When did you start at ${k.company}?` : k.field === 'company' ? 'What was the company called?' : k.label);
async function vaultScreen(box, ui) {
  const p = await call('profile.get');
  const tips = await call('profile.strengthenList').catch(() => []);
  const checks = []; // "A few more checks" is gone: duplicates are merged for them instead.
  const conflicts = p.conflicts.filter((c) => c.chosen == null && c.field !== 'title');
  const settledQs = p.conflicts.filter((c) => c.chosen != null && c.field !== 'title');
  const under = p.underselling.filter((u) => u.status === 'pending');
  const open = tips.filter((t) => t.status === 'pending' || t.status === 'kept');
  const WHY = { scale: 'Add the scale', speed: 'Say how much faster', outcome: 'Show what changed', scope: 'Show the size of it', specifics: 'Name the work', role: 'Make your part clear' };
  const done = tips.filter((t) => t.status === 'done');
  const files = Object.fromEntries(((await call('builder.status').catch(() => ({}))).materials || []).map((m) => [m.id, m.name]));
  const src = (x) => (x === 'you' ? 'you' : String(files[x] || (/^m_/.test(x || '') ? 'your files' : x || 'your files')).replace(/\.(pdf|docx?|txt|md)$/i, ''));
  const c = p.contact || {};
  box.innerHTML = `<div class="row"><b>${p.roles.length} job${p.roles.length === 1 ? '' : 's'} · ${p.roles.reduce((n, r) => n + r.bullets.length, 0)} results</b><span class="small muted">${conflicts.length + under.length + open.length + checks.length ? `${conflicts.length + under.length + open.length + checks.length} thing${conflicts.length + under.length + open.length + checks.length === 1 ? '' : 's'} to look at` : 'Every line checked. Nice.'}</span></div>
${p.roles.length ? `<section class="card stack"><h2>Your job titles</h2><p class="small muted">List every title that honestly describes each job. For each application, we use the one closest to the posting.</p>${p.roles.map((r) => `<div class="stack-s strengthen"><div><b>${esc(r.company)}</b> <span class="small muted">${esc([r.start, r.end].filter(Boolean).map((d) => niceDate(d, 'end')).join(' – '))}</span></div><div class="alt-titles" data-alts="${r.id}"><div class="row">${[r.title, ...(r.altTitles || [])].filter((t) => !(r.titlesOff || []).includes(t)).map((t) => `<span class="alt-title">${esc(t)}<button type="button" class="file-x" data-act="altoff" data-role="${r.id}" data-t="${esc(t)}" aria-label="Don’t use ${esc(t)}">×</button></span>`).join('')}</div><div class="row"><input type="text" class="alt-new" placeholder="Add a title that fits this role" style="flex:1 1 220px" aria-label="Add another title"><button type="button" class="btn small secondary" data-act="altadd" data-role="${r.id}">Add</button></div></div></div>`).join('')}</section>` : ''}
${conflicts.length || settledQs.length ? `<section class="card stack"><h2>Start and end dates</h2><p class="small muted">Your files disagree on these dates. Pick the right one, or type it.</p>
${conflicts.map((k) => `<div class="stack-s" data-conflict="${k.id}"><b>${esc(askOf(k))}</b>${k.options.map((o) => `<div class="pick-row"><span class="grow">${esc(niceDate(o.value, k.field))}</span><button type="button" class="btn small secondary" data-act="settle" data-id="${k.id}" data-v="${esc(o.value)}">This one</button></div>`).join('')}<div class="pick-row"><input type="text" class="other-v" placeholder="Something else? Type it" aria-label="Something else"><button type="button" class="btn small" data-act="settle" data-id="${k.id}">Use mine</button></div></div>`).join('')}${settledQs.map((k) => `<div class="stack-s strengthen done"><b>${esc(askOf(k))}</b><div class="pick-row"><span class="grow"><span class="file-mark" aria-hidden="true" style="display:inline-grid;margin-right:8px">✓</span>${esc(niceDate(k.chosen, k.field))}</span><button type="button" class="btn small" data-act="reopenq" data-id="${k.id}">Change</button></div></div>`).join('')}</section>` : ''}
${under.length ? `<section class="card stack"><h2>Is this true?</h2><p class="small muted">We found these in your reviews and other files, not your resumes. Add the ones that are true.</p>
${under.map((u) => `<div class="stack-s" data-under="${u.id}"><div>${esc(u.text)}</div><div class="small muted">Found in ${esc(src(u.source))}${u.company ? ` · ${esc(u.company)}` : ''}</div><textarea class="hidden u-edit" style="min-height:60px">${esc(u.text)}</textarea><div class="row"><button class="btn small secondary" data-act="under" data-id="${u.id}" data-d="added">Yes, add it</button><button class="btn small" data-act="underedit" data-id="${u.id}">Not quite, let me fix it</button><button class="btn small" data-act="under" data-id="${u.id}" data-d="no">No</button></div></div>`).join('')}</section>` : ''}
${tips.length ? `<section class="card stack"><h2>Strengthen your experience</h2><p class="small muted">One fact only you know makes these land. Answer in a few words, a rough number is fine, and we’ll rewrite the line from your answer. We never guess a number.</p>
${tips.map((t) => t.status === 'skipped' ? `<div class="stack-s strengthen done" data-tip="${t.id}"><div class="small muted"><b>Good as is</b> · ${esc(t.role)}</div><div class="tip-after"><div>${esc(t.text)}</div></div><div class="row"><button class="btn small" data-act="tipreopen" data-id="${t.id}">Edit</button></div></div>` : t.status === 'done' ? `<div class="stack-s strengthen done" data-tip="${t.id}"><div class="small muted"><b>Updated</b> · ${esc(t.role)}</div>${t.before ? `<div class="tip-before"><span class="tiny muted">Before</span><div>${esc(t.before)}</div></div>` : ''}<div class="tip-after"><span class="tiny">New line</span><div>${esc(t.text)}</div></div><div class="small muted">You said: ${esc(t.answer || '')}</div><div class="row"><button class="btn small" data-act="tipundo" data-id="${t.id}">Undo</button></div></div>`
  : `<div class="stack-s strengthen" data-tip="${t.id}"><div class="small muted">${esc(t.role)}</div><div class="tip-line">${esc(t.text)}</div><div class="small"><b>${esc(t.question)}</b></div>${(t.fields || []).length > 1 ? `<div class="tip-fields">${t.fields.map((f) => `<label class="field"><span class="small">${esc(f)}</span><input type="text" class="t-answer" data-label="${esc(f)}"></label>`).join('')}</div>` : '<input type="text" class="t-answer" placeholder="Your answer" aria-label="Your answer">'}${t.status === 'kept' ? '<div class="small muted">That answer didn’t add a new fact we could use. Try a number or a few more words.</div>' : ''}<div class="row"><button class="btn small secondary" data-act="tip" data-id="${t.id}" data-busy="Updating…">Update</button><button class="btn small" data-act="tipskip" data-id="${t.id}">Good as is</button></div></div>`).join('')}
</section>` : ''}
${checks.length ? `<section class="card stack"><h2>A few more checks</h2>
${checks.map((k) => `<div class="stack-s" data-check="${esc(k.id)}"><div>${esc(k.text)}</div>
${k.kind === 'thin' ? `<textarea class="hidden c-text" style="min-height:60px" placeholder="Something you did there, and what happened. Real numbers only."></textarea>` : ''}
<div class="row">${k.kind === 'gap' ? '<button class="btn small secondary" data-act="addrole">Add a job</button><button class="btn small" data-act="dismiss" data-id="' + esc(k.id) + '">That was a break</button>' : k.kind === 'thin' ? '<button class="btn small secondary" data-act="thinopen" data-id="' + esc(k.id) + '">Add a result</button><button class="btn small hidden" data-act="thinsave" data-id="' + esc(k.id) + '" data-company="' + esc(k.company) + '">Save it</button><button class="btn small" data-act="dismiss" data-id="' + esc(k.id) + '">It’s fine as is</button>' : '<button class="btn small secondary" data-act="delbullet" data-id="' + esc(k.bulletId) + '">Remove the second one</button><button class="btn small" data-act="dismiss" data-id="' + esc(k.id) + '">Keep both</button>'}</div></div>`).join('')}</section>` : ''}
<section class="card stack"><h2>Your personal statement</h2><p class="small muted">${p.summary ? 'The short paragraph at the top of your resume. We found this in your files; edit it any way you like.' : 'The short paragraph at the top of a resume. Don’t have one? Leave this empty, or write a few sentences about the work you do.'}</p><textarea id="pstatement" rows="4" placeholder="Two or three sentences about the work you do">${esc(p.summary || '')}</textarea><span class="tiny muted" id="pstate-note"></span></section>
<section class="list"><div class="list-head">Your jobs and results</div>
${p.roles.map((r) => `<details class="item" style="display:block"><summary class="row" style="cursor:pointer"><span class="grow"><b>${esc(r.title)}</b> · ${esc(r.company)} <span class="small muted">· ${esc(niceDate(r.start || '', 'start'))} – ${esc(niceDate(r.end || '', 'end'))} · ${r.bullets.length} result${r.bullets.length === 1 ? '' : 's'}</span></span><button type="button" class="btn small" data-act="delrole" data-id="${r.id}">Delete</button></summary>
<div class="stack-s" style="margin-top:12px"><div class="row"><input type="text" value="${esc(r.title)}" data-role="${r.id}" data-f="title" style="flex:1 1 200px" aria-label="Title"><input type="text" value="${esc(r.company)}" data-role="${r.id}" data-f="company" style="flex:1 1 200px" aria-label="Company"><input type="text" value="${esc(r.start)}" data-role="${r.id}" data-f="start" style="width:110px" aria-label="Start"><input type="text" value="${esc(r.end)}" data-role="${r.id}" data-f="end" style="width:110px" aria-label="End"></div>
${r.bullets.map((b) => `<div class="row"><textarea data-bullet="${b.id}" style="min-height:44px;flex:1 1 300px">${esc(b.text)}</textarea><button class="btn small" data-act="delbullet" data-id="${b.id}">Delete</button></div>`).join('')}</div></details>`).join('') || '<div class="item muted">No jobs yet. Add a resume and we’ll fill this in.</div>'}</section>
<details class="card"><summary style="cursor:pointer"><b>Your contact details</b> <span class="small muted">${esc([c.name, c.email].filter(Boolean).join(' · '))}</span></summary><div class="grid" style="margin-top:12px">${[['name', 'Name'], ['email', 'Email'], ['phone', 'Phone'], ['location', 'City, State'], ['linkedin', 'LinkedIn link'], ['website', 'Website or portfolio']].map(([k, l]) => `<label class="field">${l}<input type="text" data-contact="${k}" value="${esc(c[k] || '')}"></label>`).join('')}</div></details>
<div class="row"><a class="btn" href="#/build/resume">+ Add another resume</a></div>`;
  const again = () => vaultScreen(box, ui);
  box.querySelector('#pstatement')?.addEventListener('change', async (e) => { await call('profile.setSummary', { text: e.target.value.trim() }); box.querySelector('#pstate-note').textContent = 'Saved.'; });
  box.querySelectorAll('[data-conflict] input[type=radio]').forEach((r) => (r.onchange = () => r.closest('.row').querySelector('input[type=text]').classList.toggle('hidden', r.value !== '__other')));
  box.querySelectorAll('[data-bullet]').forEach((t) => (t.onchange = () => call('profile.updateBullet', { bulletId: t.dataset.bullet, text: t.value }).then(() => toast('Saved.'))));
  box.querySelectorAll('[data-role]').forEach((t) => (t.onchange = () => call('profile.updateRole', { roleId: t.dataset.role, [t.dataset.f]: t.value }).then(() => toast('Saved.'))));
  box.querySelectorAll('[data-contact]').forEach((t) => (t.onchange = () => call('profile.setContact', { [t.dataset.contact]: t.value })));
  // One click listener for the vault, however many times it redraws (stacked listeners ran each click several times).
  box._acts = {
    settle: async (b) => {
      const row = box.querySelector(`[data-conflict="${b.dataset.id}"]`);
      const value = b.dataset.v ?? row.querySelector('.other-v').value.trim();
      if (!value) return toast('Type what’s right first.', true);
      await call('profile.settle', { conflictId: b.dataset.id, value }); again();
    },
    under: async (b) => { const ed = box.querySelector(`[data-under="${b.dataset.id}"] .u-edit`); await call('profile.undersell', { itemId: b.dataset.id, decision: b.dataset.d, text: ed && !ed.classList.contains('hidden') ? ed.value : undefined }); again(); },
    underedit: (b) => { const row = box.querySelector(`[data-under="${b.dataset.id}"]`); row.querySelector('.u-edit').classList.remove('hidden'); row.querySelector('.u-edit').focus(); b.remove(); },
    tip: (b) => act(b, async () => { const ins = [...box.querySelectorAll(`[data-tip="${b.dataset.id}"] .t-answer`)]; const ans = ins.length > 1 ? ins.filter((x) => x.value.trim()).map((x) => `${x.dataset.label}: ${x.value.trim()}`).join('; ') : ins[0].value; await call('profile.answerStrengthen', { id: b.dataset.id, answer: ans }); again(); }),
    reopenq: async (b) => { await call('profile.reopenConflict', { conflictId: b.dataset.id }); again(); },
    tipreopen: async (b) => { await call('profile.reopenStrengthen', { id: b.dataset.id }); again(); },
    tipskip: async (b) => { await call('profile.skipStrengthen', { id: b.dataset.id }); again(); },
    tipundo: async (b) => { await call('profile.undoStrengthen', { id: b.dataset.id }); again(); },
    altadd: async (b) => { const r = p.roles.find((x) => x.id === b.dataset.role); const v = box.querySelector(`[data-alts="${r.id}"] .alt-new`).value.trim(); if (!v) return; await call('profile.setAltTitles', { roleId: r.id, titles: [...(r.altTitles || []), v] }); if ((r.titlesOff || []).includes(v)) await call('profile.setTitlesOff', { roleId: r.id, titles: r.titlesOff.filter((x) => x !== v) }); again(); },
    altoff: async (b) => { const r = p.roles.find((x) => x.id === b.dataset.role); const off = new Set([...(r.titlesOff || []), b.dataset.t]); if ([r.title, ...(r.altTitles || [])].every((x) => off.has(x))) return toast('Keep at least one title.', true); await call('profile.setTitlesOff', { roleId: r.id, titles: [...off] }); again(); },
    delrole: async (b) => { if (confirm('Delete this job and all its lines from your vault?')) { await call('profile.removeRole', { roleId: b.dataset.id }); again(); } },
    delbullet: async (b) => { await call('profile.removeBullet', { bulletId: b.dataset.id }); again(); },
    dismiss: async (b) => { await call('profile.dismissCheck', { id: b.dataset.id }); again(); },
    thinopen: (b) => { const row = b.closest('[data-check]'); row.querySelector('.c-text').classList.remove('hidden'); row.querySelector('[data-act=thinsave]').classList.remove('hidden'); row.querySelector('.c-text').focus(); b.remove(); },
    thinsave: async (b) => { const t = b.closest('[data-check]').querySelector('.c-text').value.trim(); if (t.length < 8) return toast('Tell us a little more first.', true); await call('profile.addBullet', { company: b.dataset.company, text: t }); again(); },
    addrole: () => modal(`<h2>Add a job</h2><div class="grid"><label class="field">Title<input type="text" id="rt"></label><label class="field">Company<input type="text" id="rc"></label><label class="field">Start (YYYY-MM)<input type="text" id="rs" placeholder="2020-04"></label><label class="field">End (YYYY-MM)<input type="text" id="re" placeholder="2021-01"></label></div><div class="row"><button class="btn primary" id="radd">Add it</button><button class="btn" data-close>Cancel</button></div>`, { onMount: (m, close) => { m.querySelector('#radd').onclick = async () => { try { await call('profile.addRole', { title: m.querySelector('#rt').value, company: m.querySelector('#rc').value, start: m.querySelector('#rs').value, end: m.querySelector('#re').value, bullets: [] }); close(); again(); } catch (e) { toast(e.message, true); } }; } }),
  };
  if (!box._bound) { box._bound = true; box.addEventListener('click', (e) => { const el = e.target.closest('[data-act]'); const fn = el && box.contains(el) && box._acts[el.dataset.act]; if (fn) { e.preventDefault(); Promise.resolve(fn(el, e)).catch(() => {}); } }); }
}

// The prompt people paste into Claude (with Gmail or Google Drive connected) to gather their files.
// For people whose email or documents are connected to their own AI assistant: we never read their inbox ourselves. (2026-12-19)
const SAMPLES_PROMPT = "Please look through my email and documents and find 3 to 5 things I wrote myself, in my own words: longer emails to friends or coworkers, posts, notes or letters. Pick ones that sound most like me. Skip anything forwarded, written mostly by someone else or written with AI, and leave out other people's private details. Paste each one in full, with one line above it saying what it is.";
const LETTERS_PROMPT = "Please look through my email and documents and find cover letters I wrote and sent for jobs: in sent mail, attachments and documents. Pick the 2 or 3 that sound most like me, newest first. Paste each one in full, with one line above it saying the company, the role and the date. Leave out anything written mostly by someone else or with AI.";
const INTERVIEWS_PROMPT = "Please look through my email and calendar and list the jobs I interviewed for in the last 3 years: the company, the job title and roughly when. Include ones that didn't work out. One per line, like: Company, Job title, Month Year. Leave out recruiter messages that never led to an interview.";
const RESUMES_PROMPT = "Please look through my email, documents and files and find every version of my resume from about the last 10 years, old ones too: attachments I sent, files in my drive and on my computer. List each one with its file name and date, newest first, so I can download them and add them to Margo.";
const AI_PROMPTS = { samples: SAMPLES_PROMPT, letters: LETTERS_PROMPT, interviews: INTERVIEWS_PROMPT, resumes: RESUMES_PROMPT };
// One tip, everywhere people would otherwise have to dig: copy a ready-made request into their own Claude or ChatGPT.
// Margo never reads anyone's inbox itself. (Emily, 2026-12-19: "give them that option every time.")
function aiTip(key, lead, rest) {
  return `<div class="ai-tip"><p><b>${lead}</b> If your email or documents are connected to Claude or ChatGPT, ${rest}</p>
<div class="ai-tip-acts"><button type="button" class="btn secondary small" data-aiopen="claude" data-aiprompt="${key}">Ask Claude</button><button type="button" class="btn secondary small" data-aiopen="chatgpt" data-aiprompt="${key}">Ask ChatGPT</button><span class="tiny" data-copied role="status">We open it with the request written for you.</span></div></div>`;
}
const AI_SITES = { claude: 'https://claude.ai/new?q=', chatgpt: 'https://chatgpt.com/?q=' };
function wireAiTips(box) {
  box.querySelectorAll('[data-aiopen]').forEach((b) => (b.onclick = async () => {
    const text = AI_PROMPTS[b.dataset.aiprompt];
    const said = b.parentElement.querySelector('[data-copied]');
    // Also copy it, in case the site doesn't fill it in.
    try { await navigator.clipboard.writeText(text); said.textContent = 'Opened in a new tab. It’s copied too, in case you need to paste it.'; } catch { said.textContent = 'Opened in a new tab.'; }
    window.open(AI_SITES[b.dataset.aiopen] + encodeURIComponent(text), '_blank', 'noopener');
  }));
}
// One place to paste or upload: a single box with the upload button inside, and drop a file anywhere on it.
function pasteSlot({ text, file, placeholder, accept, kinds, min = 96, status = '' }) {
  return `<div class="slot"><textarea class="${text}" placeholder="${placeholder}" style="min-height:${min}px" aria-label="${placeholder}"></textarea>
<div class="slot-foot"><label class="slot-upload"><span aria-hidden="true">↑</span> Upload a file<input type="file" class="sr ${file}" accept="${accept}"></label><span class="tiny">${kinds}, or drop it here</span></div>${status}</div>`;
}
function wireDrops(box) {
  box.querySelectorAll('.slot').forEach((sl) => {
    const input = sl.querySelector('input[type=file]');
    sl.ondragover = (e) => { e.preventDefault(); sl.classList.add('over'); };
    sl.ondragleave = () => sl.classList.remove('over');
    sl.ondrop = (e) => { e.preventDefault(); sl.classList.remove('over'); if (!e.dataTransfer?.files?.length) return; input.files = e.dataTransfer.files; input.dispatchEvent(new Event('change')); };
  });
}
const GATHER_PROMPT = "I'm setting up Margo, an app that helps me job hunt. Please search everywhere you can reach: my Gmail, my Google Drive, and the files on my computer if you have access. Tell me at the start which of these you can reach, and skip the rest. Go back 5 to 10 years and be thorough: check sent mail, attachments, and letters pasted into the body of an email. Download each file you find and give it to me right here in this chat, named clearly (for example \"Resume - Acme (Mar 2024).pdf\"), so I can save them all at once. For a letter written in the body of an email, save the text as its own file. If you can't download something, give me its name, date and a link instead. Group them under these headings, newest first, and don't change, summarize or rewrite anything.\n\n1. Resumes: every resume or CV of mine I've made or sent in roughly the last 10 years, including old versions and ones tailored to a specific job. Look for attachments and documents with \"resume\", \"CV\" or my name in the title. Only my own: skip resumes I edited or reviewed for other people.\n2. Cover letters: every cover letter I've written or sent for my own applications, including ones pasted into the body of an email. Skip ads and newsletters about cover letters.\n3. My own writing: 3 to 5 longer things I wrote myself in a normal, natural voice, like a long email to a friend or coworker, a post, a bio or a project write-up. Skip anything written by someone else or by AI.\n4. Job postings: job descriptions I saved, sent to myself or got from a recruiter, and the postings for jobs I applied to or interviewed for. Save each description as its own file named with the company, the job title and the date. If only a link survives, give me the link.\n5. LinkedIn: my LinkedIn profile link (linkedin.com/in/…), if it appears anywhere, such as an email signature or a LinkedIn notification.\n\nSkip anything that isn't about my work or job search, like leases, receipts or medical forms. Open each email and check the attachment's real file name before listing it. At the end, list anything you couldn't open. Don't send, share, delete or move anything.";

let fitExtra = 0;
let writingExtra = 0;
let letterExtra = 0;
let ownBuilding = null; // the rebuild of their own design, started when they pick it // extra empty cover letter slots opened with + Add another
let writingDials = false;

const BLOCKED = /linkedin\.com|indeed\.com|glassdoor\.com|ziprecruiter\.com/i;
const blockedName = (u) => (u.match(/linkedin|indeed|glassdoor|ziprecruiter/i)?.[0] || '').toLowerCase().replace('linkedin', 'LinkedIn').replace('indeed', 'Indeed').replace('glassdoor', 'Glassdoor').replace('ziprecruiter', 'ZipRecruiter');
// One job: paste the link, paste the description, or upload a file. Any one is enough.
function postingCard(n, panel, dream) {
  return `<div class="card tight stack adder" data-slot ${panel ? `data-panel="${panel}"` : ''}>
${n ? `<h3>Job ${n}</h3>` : ''}
<label class="field">Paste the link<input type="url" class="job-url" placeholder="https://…"></label>
<div class="note hidden job-warn" role="status"></div>
<div class="or" aria-hidden="true"><span>or</span></div>
<label class="field">${dream ? 'Paste the job description, or describe your dream job' : 'Paste the job description'}<textarea class="job-text" placeholder="${dream ? 'Paste the posting, or tell us about it: the title, the kind of company, what you’d be doing' : 'Copy and paste the whole posting'}" style="min-height:86px"></textarea></label>
<div class="or" aria-hidden="true"><span>or</span></div>
<div class="row"><label class="btn">Upload a file<input type="file" class="sr job-file" accept=".pdf,.docx,.txt,.md,.png,.jpg,.jpeg"></label><span class="tiny muted">PDF, Word or a screenshot of the posting</span></div>
${n ? '<p class="small job-status" role="status" aria-live="polite"></p>' : `<div class="row"><button class="btn secondary" data-act="addjob" data-busy="Reading the job…">${dream ? 'Add my dream job' : 'Add this job'}</button></div>`}</div>`;
}
const jobRow = (x, kind, n) => `<div class="item">${n ? `<b>Job ${n}</b>` : ''}${tag(kind === 'interviewed' ? 'Got an interview' : kind === 'reach' ? 'Aspirational' : 'Suits you', kind === 'interviewed' ? 'good' : kind === 'reach' ? 'info' : 'spark')}<div class="grow"><div>${esc(x.title || 'Job')}${x.company ? ` · ${esc(x.company)}` : ''}</div><div class="small muted">${esc([x.location, x.pay, x.url ? (() => { try { return new URL(x.url).hostname.replace(/^www\./, ''); } catch { return ''; } })() : x.fromMemory ? 'From memory' : 'Pasted'].filter(Boolean).join(' · '))}${x.needsDetails || x.waiting ? ' · We’ll fill in the details once Claude is connected.' : ''}</div></div><button class="btn small" data-act="rmjob" data-id="${x.id}">Remove</button></div>`;

function jobAdder(list, kind, max) {
  const full = max && list.length >= max;
  // The easy way first (2026-12-19): type the company and the job title, and we look for the posting.
  // Pasting a link or the description is the backup, folded away.
  const finder = `<div class="card tight stack adder finder">
<div class="grid-s"><label class="field"><span>Company${kind === 'reach' ? ' <span class="muted" style="font-weight:400">(optional)</span>' : ''}</span><input id="memco" autocomplete="off" placeholder="${kind === 'interviewed' ? 'Where you interviewed' : kind === 'reach' ? 'Dream employer, if any' : 'e.g. Patagonia'}"></label><label class="field">Job title<input id="memtitle" autocomplete="off" placeholder="Roughly is fine"></label></div>
<div class="row"><button class="btn secondary" data-act="findold" data-busy="Looking for it…">Find it</button>${kind === 'reach' ? '<button class="btn" data-act="addmemory" data-busy="Adding…">Just add the title</button>' : ''}<span class="tiny muted">We search the company’s job site and the web for you.</span></div>
<div id="memfound" class="stack"></div>
<div class="stack hidden" id="memtell">
<label class="field">What the job was about <span class="muted">(optional)</span><textarea id="memtext" placeholder="Jot it down loosely: what you’d have done, who you’d work with, the tools, anything you remember." style="min-height:110px"></textarea></label>
<div class="row" id="memspeak"></div>
<div class="row"><button class="btn secondary" data-act="addmemory" data-busy="Adding…">Add it anyway</button></div></div></div>`;
  // Jobs that suit you: 2 to 4, one numbered card each; two show to start, "Add another job" opens more.
  if (kind === 'fit') {
    const open = Math.min(4 - list.length, Math.max(2 - list.length, 0) + (fitExtra || 0));
    const cards = Array.from({ length: open }, (_, i) => postingCard(list.length + i + 1));
    return `${list.length ? `<div class="list">${list.map((x, i) => jobRow(x, kind, i + 1)).join('')}</div>` : ''}
${list.length < 4 ? `${finder}
<details class="paste-instead"${fitExtra ? ' open' : ''}><summary>Have the links? Paste them instead</summary><div class="stack">${cards.join('')}
${list.length + open < 4 ? '<div class="row"><button class="btn" data-act="morejob">+ Add another job</button></div>' : ''}</div></details>` : ''}`;
  }
  if (kind === 'interviewed') return `${full ? '' : `${finder}<details class="paste-instead"><summary>Have the posting? Paste it instead</summary>${postingCard(0, null, false)}</details>`}
<div class="list" id="joblist" ${list.length ? '' : 'hidden'}>${list.map((x) => jobRow(x, kind)).join('')}</div>`;
  if (kind === 'reach') return `${full ? '' : `<div id="dreamideas" class="stack-s">${working('Thinking of a few for you…')}</div>
<div class="hidden stack" id="dreamelse">${finder}<details class="paste-instead"><summary>Have a posting or want to describe it? Paste it instead</summary>${postingCard(0, null, true)}</details></div>`}
<div class="list" id="joblist" ${list.length ? '' : 'hidden'}>${list.map((x) => jobRow(x, kind)).join('')}</div>`;
  return `${full ? '' : postingCard(0, null, kind === 'reach')}
<div class="list" id="joblist" ${list.length ? '' : 'hidden'}>${list.map((x) => jobRow(x, kind)).join('')}</div>`;
}

function wireAdder(el, kind, ui) {
  const add = (args) => call('want.addExample', { kind, ...args });
  el.querySelectorAll('.job-file').forEach((f) => f.addEventListener('change', async (e) => {
    const [file] = await readFiles(e.target.files);
    try { await add({ file }); ui.repaint(); } catch (ex) { toast(ex.message, true); }
  }));
  // Only warn about LinkedIn, Indeed and the like when someone actually pastes one of their links.
  el.querySelectorAll('.job-url').forEach((u) => u.addEventListener('input', () => {
    const w = u.closest('[data-slot]').querySelector('.job-warn'), site = blockedName(u.value);
    w.classList.toggle('hidden', !site);
    if (site) w.innerHTML = `${site} doesn’t let us open its job pages. Paste the description below, or type the company and job title above and we’ll find it for you.`;
  }));
  // Numbered cards (jobs that suit you) add themselves: a readable link as soon as it's pasted, a description when they move on.
  const commit = async (card) => {
    if (card.dataset.busy) return true;
    const url = card.querySelector('.job-url').value.trim(), text = card.querySelector('.job-text').value.trim();
    if (!text && (!url || BLOCKED.test(url))) return false;
    if (!text && !/^(https?:\/\/)?[^\s.]+\.[^\s]+$/.test(url)) return false;
    const st = card.querySelector('.job-status');
    card.dataset.busy = '1'; if (st) st.textContent = 'Reading the job…';
    try { await add({ url, text }); return true; }
    catch (ex) { if (st) st.textContent = ''; toast(ex.message, true); return false; }
    finally { delete card.dataset.busy; }
  };
  const numbered = [...el.querySelectorAll('[data-slot]')].filter((c) => c.querySelector('.job-status'));
  for (const card of numbered) {
    card.querySelector('.job-url').addEventListener('change', async () => { if (await commit(card)) ui.repaint(); });
    card.querySelector('.job-text').addEventListener('change', async () => { if (card.querySelector('.job-text').value.trim().length >= 80 && await commit(card)) ui.repaint(); });
  }
  // Continue adds anything still sitting in a card.
  el.__repaint = ui.repaint;
  el.__commitAll = async () => { let n = 0; for (const card of numbered) if (await commit(card)) n += 1; return n; };
  on(el, {
    morejob: () => { fitExtra += 1; ui.repaint(); },
    addjob: (b) => act(b, async () => {
      const card = b.closest('[data-slot]');
      const url = card.querySelector('.job-url').value.trim(), text = card.querySelector('.job-text').value.trim();
      if (!url && !text) throw new Error('Add a link to the job, paste its description, or upload a file.');
      if (BLOCKED.test(url) && !text) throw new Error('That site doesn’t let us open its job pages. Paste the job description too.');
      await add({ url, text });
      ui.repaint();
    }),
    rmjob: async (b) => { await call('want.removeExample', { id: b.dataset.id }); ui.repaint(); },
    mode: (b) => {
      el.querySelectorAll('[data-act="mode"]').forEach((c) => c.setAttribute('aria-pressed', String(c === b)));
      el.querySelectorAll('[data-panel]').forEach((p) => p.classList.toggle('hidden', p.dataset.panel !== b.dataset.mode));
    },
    tellus: () => { el.querySelector('#memtell').classList.remove('hidden'); el.querySelector('#memtext').focus(); },
    findold: (b) => act(b, async () => {
      const company = el.querySelector('#memco').value.trim(), title = el.querySelector('#memtitle').value.trim();
      if (!company || !title) throw new Error(kind === 'reach' && title ? 'Add a company to look for a posting, or press Just add the title.' : 'Add the company and the job title, and we’ll look for the posting.');
      const box = el.querySelector('#memfound');
      const found = await call('want.findPosting', { company, title, kind });
      el.__found = found;
      box.innerHTML = found.length ? `<p class="small"><b>Is one of these it?</b> If it’s close, that works too.</p>${found.map((f, i) => `<div class="card tight stack"><div class="row between"><b>${esc(f.title)} · ${esc(f.company)}</b>${tag(f.match === 'same job' ? 'Looks like the one' : 'Similar job there', f.match === 'same job' ? 'good' : 'info')}</div>
<p class="small muted">${esc(f.when === 'unknown' ? '' : `Posted ${f.when} · `)}<a href="${esc(f.url)}" target="_blank" rel="noopener">${esc((() => { try { return new URL(f.url).hostname.replace(/^www\./, ''); } catch { return 'Open'; } })())}</a></p>
${f.description ? `<p class="small">${esc(f.description.slice(0, 280))}${f.description.length > 280 ? '…' : ''}</p>` : ''}
<div class="row"><button class="btn secondary small" data-act="usefound" data-i="${i}" data-busy="Adding…">Use this one</button></div></div>`).join('')}
<p class="small">None of these? <button class="btn link" data-act="tellus">Add it with just the company and title</button></p>`
        : '<div class="note">We couldn’t find that posting. No problem: the company and title are enough to go on. Add a few words about it if you like.</div>';
      if (!found.length) el.querySelector('#memtell').classList.remove('hidden');
    }),
    usefound: (b) => act(b, async () => {
      const f = el.__found[Number(b.dataset.i)];
      await add({ company: f.company, title: f.title, url: f.url, text: f.description });
      ui.repaint();
    }),
    addmemory: (b) => act(b, async () => {
      const company = el.querySelector('#memco').value.trim(), title = el.querySelector('#memtitle').value.trim(), notes = el.querySelector('#memtext').value.trim();
      if (!title || (!company && kind !== 'reach')) throw new Error(kind === 'reach' ? 'Add the job title.' : 'Add the company and the job title. The rest can be loose.');
      await add({ company, title, notes });
      ui.repaint();
    }),
  });
  // Dream job: a few ideas from their own history, plus Something else.
  const ideasBox = el.querySelector('#dreamideas');
  if (ideasBox) call('want.dreamIdeas').then((ideas) => {
    if (!ideas.length) { ideasBox.innerHTML = ''; el.querySelector('#dreamelse')?.classList.remove('hidden'); return; }
    ideasBox.innerHTML = `<p class="small">A few ideas from your background. Tap one, or pick Something else.</p><div class="dream-ideas">${ideas.map((x, i) => `<button type="button" class="dream-idea" data-idea="${i}"><b>${esc(x.title)}</b>${x.why ? `<span class="tiny muted">${esc(x.why)}</span>` : ''}</button>`).join('')}<button type="button" class="dream-idea dream-else" data-else><b>Something else</b><span class="tiny muted">Tell us the job, and we’ll look for it.</span></button></div>`;
    ideasBox.querySelectorAll('[data-idea]').forEach((b) => (b.onclick = () => act(b, async () => { const x = ideas[Number(b.dataset.idea)]; await add({ title: x.title, notes: x.why }); ui.repaint(); })));
    ideasBox.querySelector('[data-else]').onclick = (e) => { e.currentTarget.setAttribute('aria-pressed', 'true'); const box = el.querySelector('#dreamelse'); box.classList.remove('hidden'); box.querySelector('#memtitle')?.focus(); };
  }).catch(() => { ideasBox.innerHTML = ''; el.querySelector('#dreamelse')?.classList.remove('hidden'); });
  const speak = el.querySelector('#memspeak');
  if (speak) {
    if (canSpeak()) { speak.append(micButton(el.querySelector('#memtext'))); speak.insertAdjacentHTML('beforeend', '<span class="tiny muted">Talk it through. We’ll type as you speak.</span>'); }
    else speak.innerHTML = `<span class="tiny muted">Rather talk? ${esc(dictateHint().replace(/^p/, 'P'))}.</span>`;
  }
}

// ----- Change one answer later, in an overlay (setup itself only runs the first time) -----
const EDIT_TITLE = { sweetspot: 'Job titles we look for', interviewed: 'Where you’ve interviewed recently', fit: 'Jobs that suit you', recent: 'How recent', reach: 'Aspirational job', where: 'Where and how you want to work', pay: 'Pay', never: 'Never show me', relocate: 'Relocation', start: 'Estimated earliest start date', linkedin: 'LinkedIn' };
export async function editAnswer(qid, onSaved) {
  const q = Q.find((x) => x.id === qid);
  if (!q) return;
  let st = await call('builder.status'), answers = await call('builder.answers'), box;
  const ui = { get answers() { return answers; }, async repaint() { st = await call('builder.status'); answers = await call('builder.answers'); paint(); } };
  const paint = () => { box.innerHTML = q.body(st, ui); q.mount?.(box, st, ui); };
  const lists = ['interviewed', 'fit', 'reach'].includes(qid);
  modal(`<h2>${esc(EDIT_TITLE[qid] || 'Change your answer')}</h2><p class="muted small">${typeof q.help === 'function' ? q.help(st) : q.help}</p><div class="stack edit-body"></div>
<div class="row"><button class="btn primary" data-save data-busy="Saving…">${lists ? 'Done' : 'Save'}</button>${lists ? '' : '<button class="btn" data-close>Cancel</button>'}</div>`, { wide: lists || qid === 'sweetspot', onMount: (m, close) => {
    box = m.querySelector('.edit-body');
    paint();
    m.querySelector('[data-save]').onclick = (e) => act(e.currentTarget, async () => {
      const r = q.next ? await q.next(box, st, ui) : undefined;
      if (r === false) return;
      q.leave?.();
      close(); toast('Saved.'); onSaved?.();
    });
  } });
}
