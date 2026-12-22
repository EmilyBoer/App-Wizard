import { call, aw, esc, sparkle, toast, on, modal, chip, canSpeak, micButton, dictateHint } from './lib.js';
import * as admin from './screens/admin.js';
import * as login from './screens/login.js';
import * as account from './screens/account.js';
import * as setup from './screens/setup.js';
import * as dashboard from './screens/dashboard.js';
import * as job from './screens/job.js';
import * as tracker from './screens/tracker.js';
import * as interviews from './screens/interviews.js';
import * as documents from './screens/documents.js';
import * as profile from './screens/profile.js';
import * as help from './screens/help.js';
import * as chat from './screens/chat.js';
import * as builder from './screens/builder.js';
import * as extensionPage from './screens/extension.js';
import * as answersPage from './screens/answers.js';

const root = document.getElementById('app');
const NAV = [['Profile', '#/profile'], ['Journey', '#/journey'], ['Interviews', '#/interviews'], ['Documents', '#/documents'], ['Answers', '#/answers'], ['Extension', '#/extension'], ['Account', '#/account'], ['Help', '#/help']];
const ROUTES = { answers: answersPage, admin, login, account, setup, build: builder, extension: extensionPage, journey: dashboard, dashboard, tracker: dashboard, job, interviews, interview: interviews, documents, doc: documents, profile, help };

export const app = {
  overview: null,
  async refresh() { try { app.overview = await call('app.overview'); paintNav(); } catch {} return app.overview; },
  go(hash) { if (location.hash === hash) route(); else location.hash = hash; },
  openChat(jobId, starter) { chat.open({ jobId, app, starter }); },
};
// Light or dark inside the app. Remembered in this browser; light unless someone picks dark.
app.theme = () => { try { return localStorage.getItem('margo-theme') === 'dark' ? 'dark' : 'light'; } catch { return 'light'; } };
// The website runs the morning check in your own time zone (December 22).
app.saveTimeZone = () => { try { const tz = Intl.DateTimeFormat().resolvedOptions().timeZone; if (tz && sessionStorage.getItem('margo-tz') !== tz) call('settings.save', { timeZone: tz }).then(() => sessionStorage.setItem('margo-tz', tz)).catch(() => {}); } catch {} };
app.applyTheme = (inside) => {
  const dark = app.theme() === 'dark', h = document.documentElement.classList;
  h.toggle('light-app', inside && !dark); h.toggle('dark-app', inside && dark);
  const b = document.querySelector('.theme-btn');
  if (b) { b.textContent = dark ? 'Light mode' : 'Dark mode'; b.setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode'); }
  document.querySelectorAll('[data-theme-pick]').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.themePick === app.theme())));
};
app.setTheme = (t) => { try { localStorage.setItem('margo-theme', t); } catch {} app.applyTheme(!document.body.classList.contains('building')); };
window.margo = app; window.margot = app; window.appWizard = app; // old names kept for the extension and tests

function shell() {
  root.innerHTML = `
<header class="top"><div class="top-in">
  <a class="brand" href="#/journey" aria-label="Margo, home">${sparkle(18)}margo</a>
  <nav class="nav" aria-label="Main"></nav>
  <button class="btn small theme-btn" data-act="theme" aria-label="Switch to dark mode">Dark mode</button>
  <button class="ask" data-act="feedback">${sparkle(12)}Feedback</button>
  <button class="btn small logout" data-act="me">Log out</button>
</div></header>
<main id="screen"></main>`;
  on(root.querySelector('.top'), {
    chat: () => app.openChat(currentJobId()),
    feedback: () => openFeedback(),
    theme: () => app.setTheme(app.theme() === 'dark' ? 'light' : 'dark'),
    me: () => { if (confirm('Log out of Margo?')) call('auth.logout').then(() => app.go('#/login')); },
  });
}

// Beta feedback: say or type what happened; the page and the part of it come along automatically.
function openFeedback() {
  const screen = document.querySelector('#screen');
  const here = (location.hash.split('/')[1] || 'journey').split('?')[0];
  const pageName = (NAV.find(([, h]) => h.slice(2) === here) || [])[0] || ({ build: 'Setup', job: 'A job', doc: 'A document', interview: 'An interview', admin: 'Owner page' })[here] || here;
  const parts = pageParts(screen);
  const opt = (v, l) => `<option value="${v}">${esc(l)}</option>`;
  modal(`<h2>Tell us what’s up</h2><p class="muted small">You’re on <b>${esc(pageName)}</b>. Pick the spot and we’ll show you where it is, or keep it general. Talking is fine.</p>
<div class="row" role="group" aria-label="What kind">${[['problem', 'Something’s wrong'], ['idea', 'An idea'], ['love', 'Something I love']].map(([k, l], i) => chip(l, i === 0, `data-kind="${k}"`)).join('')}</div>
<div class="fb-where"><label class="field">Where?<select id="fb-sec">${opt('general', `In general, not one spot`)}${parts.map((p, i) => opt(i, p.label)).join('')}<option value="picked" hidden></option></select></label><button type="button" class="btn small secondary" id="fb-point">Point to it on the page</button></div>
<label class="field" id="fb-subwrap" hidden>Which bit?<select id="fb-sub"></select></label>
<label class="field">What happened?<textarea id="fb-text" style="min-height:120px" placeholder="What you did, what you expected, and what happened instead."></textarea></label>
<div class="row fb-foot"><button class="btn primary" id="fb-send">Send it</button><span id="fb-speak"></span><button class="btn" data-close>Cancel</button></div>`, { side: true, onClose: () => spot(null), onMount: (m, close) => {
    const sp = m.querySelector('#fb-speak');
    if (canSpeak()) sp.append(micButton(m.querySelector('#fb-text'))); else sp.innerHTML = `<span class="tiny muted">Rather talk? ${esc(dictateHint().replace(/^p/, 'P'))}.</span>`;
    m.querySelectorAll('[data-kind]').forEach((c) => (c.onclick = () => m.querySelectorAll('[data-kind]').forEach((x) => x.setAttribute('aria-pressed', String(x === c)))));
    const sec = m.querySelector('#fb-sec'), sub = m.querySelector('#fb-sub'), subWrap = m.querySelector('#fb-subwrap');
    sec.onchange = () => {
      const p = parts[sec.value];
      subWrap.hidden = !p || !p.kids.length;
      sub.innerHTML = p ? opt('all', `All of “${p.label}”`) + p.kids.map((k, i) => opt(i, k.label)).join('') : '';
      spot(p ? p.el : null);
    };
    sub.onchange = () => { const p = parts[sec.value]; spot(sub.value === 'all' ? p.el : p.kids[sub.value].el); };
    // Point to it (Emily, December 22: "make sure they can pinpoint the spot"): the panel steps aside,
    // the spot under the pointer lights up, and a click or tap picks it.
    let picked = null;
    m.querySelector('#fb-point').onclick = () => pointAt(m.closest('.modal-back'), (pick) => {
      if (!pick) return;
      picked = pick;
      const o = sec.querySelector('option[value="picked"]'); o.hidden = false; o.textContent = `Your pick: ${pick.label}`;
      sec.value = 'picked'; subWrap.hidden = true;
      spot(pick.el);
    });
    m.querySelector('#fb-send').onclick = async () => {
      const p = parts[sec.value];
      const section = sec.value === 'picked' && picked ? picked.label : !p ? 'In general' : sub.value && sub.value !== 'all' ? `${p.label} › ${p.kids[sub.value].label}` : p.label;
      try {
        await call('feedback.send', { page: pageName, section, kind: m.querySelector('[data-kind][aria-pressed="true"]')?.dataset.kind, text: m.querySelector('#fb-text').value });
        close(); toast('Thank you. We read every one.');
      } catch (e) { toast(e.message, true); }
    };
  } });
}

// The parts of the page someone can point at: each heading is a section, and the smaller
// headings, tabs and buttons inside it are its bits. Only what is on this page shows.
function pageParts(screen) {
  const visible = (el) => el.offsetParent !== null && el.getBoundingClientRect().width > 0;
  const clean = (t) => t.replace(/\s+/g, ' ').trim();
  const blockOf = (h) => {
    let el = h;
    while (el.parentElement && el.parentElement !== screen && el.parentElement.getBoundingClientRect().height < innerHeight * 0.85 && !el.parentElement.querySelector(':scope > h1, :scope > h2') ) el = el.parentElement;
    if (el.parentElement && el.parentElement !== screen && el.parentElement.querySelectorAll('h1, h2').length === 1) el = el.parentElement;
    return el;
  };
  const tops = [...screen.querySelectorAll('h1, h2')].filter(visible).filter((h) => clean(h.textContent).length && clean(h.textContent).length < 70 && !h.closest('.modal'));
  const parts = [];
  const seen = new Set();
  tops.forEach((h, i) => {
    const label = clean(h.textContent);
    if (seen.has(label)) return; seen.add(label);
    const el = blockOf(h);
    const next = tops[i + 1];
    const inRange = (x) => (h.compareDocumentPosition(x) & Node.DOCUMENT_POSITION_FOLLOWING) && (!next || (x.compareDocumentPosition(next) & Node.DOCUMENT_POSITION_FOLLOWING));
    const kidSeen = new Set([label]);
    const named = '.lane > h3, .choice-label, h3, h4, summary, [role="tab"], th, .item > b, .item b:first-child, .job h3, .stat .label, .mini > b';
    const first = (x) => clean([...x.childNodes].map((n) => n.textContent.trim()).filter(Boolean)[0] || x.textContent).replace(/\s*\(\d+\)$/, '');
    const kids = [...screen.querySelectorAll(`${named}, button, a.btn`)]
      .filter((x) => visible(x) && inRange(x) && !x.closest('.modal, .nav'))
      .map((x) => {
        const isName = x.matches(named);
        const card = !isName && x.matches('.mini, button.mini');
        const text = (x.getAttribute('aria-label') || first(card && x.querySelector('b') ? x.querySelector('b') : x)).slice(0, 60);
        const label = x.matches('th') ? `The ${text} column` : x.matches('.lane > h3') ? `The ${text} lane` : x.matches('.mini > b') || card ? `The ${text} card` : isName ? text : `The “${text}” button`;
        const el = isName ? (x.closest('.choice, .lane, .item, .job, .stat, .card, .dz-group, details') || x) : x;
        return { label, el, isName };
      })
      .filter((k) => k.label.length > 1 && !/“[×✕]”/.test(k.label) && !kidSeen.has(k.label) && kidSeen.add(k.label))
      .sort((x, y) => y.isName - x.isName)
      .slice(0, 24);
    parts.push({ label, el, kids });
  });
  return parts.slice(0, 20);
}

// Pick a spot by pointing at it. Returns { el, label } (label like "Your journey › The “Not a match” button") or null on Esc.
function pointAt(back, done) {
  const screen = document.getElementById('screen') || document.body;
  const clean = (t) => String(t || '').replace(/\s+/g, ' ').trim();
  const pickable = (t) => t.closest('button, a, select, input, textarea, label, h1, h2, h3, h4, th, td, li, .tag, .pill, .mini, .card, .lane, .choice, .vault-line, .dz-thumb, .app-card, .fit-cell, .doc-row, section') || t;
  const name = (el) => {
    const titled = el.querySelector(':scope .t, :scope h3, :scope b, :scope strong');
    const isCard = Boolean(titled) && el.matches('a, .mini, .card, .app-card, .job, li, tr');
    const first = clean(el.getAttribute('aria-label') || (isCard ? titled.textContent : [...el.childNodes].map((n) => n.textContent.trim()).filter(Boolean)[0] || el.textContent)).slice(0, 60);
    const kind = isCard ? 'card' : el.matches('button, a.btn') ? 'button' : el.matches('a') ? 'link' : el.matches('input, textarea, select') ? 'field' : el.matches('.mini, .card, .app-card') ? 'card' : el.matches('.lane') ? 'lane' : el.matches('h1, h2, h3, h4') ? 'heading' : '';
    const label = el.matches('input, textarea, select') ? clean(el.closest('label')?.childNodes[0]?.textContent || el.placeholder || el.getAttribute('aria-label')) : first;
    let head = null;
    for (const h of screen.querySelectorAll('h1, h2')) if (h.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING || h.contains(el)) head = h;
    const where = head && !head.contains(el) ? `${clean(head.textContent).slice(0, 50)} › ` : '';
    return `${where}${kind ? `The “${label}” ${kind}` : `“${label}”`}`;
  };
  const tip = document.createElement('div');
  tip.className = 'fb-tip'; tip.innerHTML = 'Click or tap the spot. <b>Esc</b> to cancel.';
  document.body.append(tip);
  back.classList.add('fb-pointing');
  let hover = null;
  const ring = document.createElement('div'); ring.className = 'fb-ring fb-hover'; document.body.append(ring);
  const show = (el) => { hover = el; const r = el.getBoundingClientRect(); Object.assign(ring.style, { top: `${r.top - 4}px`, left: `${r.left - 4}px`, width: `${r.width + 8}px`, height: `${r.height + 8}px` }); };
  const move = (e) => { const t = document.elementFromPoint(e.clientX, e.clientY); if (t && !t.closest('.fb-tip') && screen.contains(t)) show(pickable(t)); };
  const finish = (pick) => {
    document.removeEventListener('pointermove', move, true); document.removeEventListener('click', click, true); document.removeEventListener('keydown', key, true);
    tip.remove(); ring.remove(); back.classList.remove('fb-pointing');
    done(pick);
  };
  const click = (e) => { const t = document.elementFromPoint(e.clientX, e.clientY); if (!t || !screen.contains(t)) return; e.preventDefault(); e.stopPropagation(); const el = pickable(t); finish({ el, label: name(el) }); };
  const key = (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); finish(null); } };
  setTimeout(() => { document.addEventListener('pointermove', move, true); document.addEventListener('click', click, true); document.addEventListener('keydown', key, true); }, 0);
}

// A soft pink ring around the spot someone picked, scrolled into view beside the panel.
function spot(el) {
  document.querySelector('.fb-ring')?.remove();
  if (!el) { document.body.classList.remove('fb-open'); return; }
  // Room to scroll the spot above the phone sheet, and sideways lanes brought into view.
  document.body.classList.add('fb-open');
  el.closest('.kanban, .scrollx')?.scrollTo({ left: el.offsetLeft - 16, behavior: 'smooth' });
  const r0 = el.getBoundingClientRect();
  const phone = innerWidth <= 700;
  const navBottom = Math.max(0, document.querySelector('.nav')?.getBoundingClientRect().bottom || 0);
  const sheetTop = phone ? (document.querySelector('.modal-back.side .modal')?.getBoundingClientRect().top || innerHeight * 0.5) : innerHeight;
  const room = sheetTop - navBottom;
  scrollTo({ top: scrollY + r0.top - navBottom - Math.max(14, (room - Math.min(r0.height, room)) / 2), behavior: 'smooth' });
  const ring = document.createElement('div');
  ring.className = 'fb-ring';
  document.body.append(ring);
  const place = () => { if (!ring.isConnected) return; const r = el.getBoundingClientRect(); Object.assign(ring.style, { top: `${r.top - 6}px`, left: `${r.left - 6}px`, width: `${r.width + 12}px`, height: `${r.height + 12}px` }); requestAnimationFrame(place); };
  place();
}

function currentJobId() { const m = location.hash.match(/^#\/job\/([^/]+)/); return m ? decodeURIComponent(m[1]) : null; }

function paintNav() {
  const nav = root.querySelector('.nav');
  if (!nav || !app.overview) return;
  const o = app.overview;
  const here = location.hash.split('/')[1] || 'dashboard';
  const map = { job: 'journey', dashboard: 'journey', tracker: 'journey', interview: 'interviews', doc: 'documents', setup: 'profile' };
  const active = map[here] || here;
  const badge = { Journey: o.newJobs };
  nav.innerHTML = (app.isAdmin ? [...NAV, ['Owner', '#/admin']] : NAV).map(([n, h]) => {
    const isOn = h.slice(2) === active;
    return `<a href="${h}" class="${isOn ? 'on' : ''}" ${isOn ? 'aria-current="page"' : ''}>${n}${badge[n] ? `<span class="count">${badge[n]}</span>` : ''}${n === 'Claude' && !o.hasKey ? ' <span class="count">!</span>' : ''}</a>`;
  }).join('');
  root.querySelector('.logout')?.setAttribute('aria-label', `Log out${o.account?.name ? ` (${o.account.name})` : ''}`);
}

async function route() {
  const [, rawName = '', ...params] = location.hash.split('/');
  const name = rawName.split('?')[0];
  // Links from emails: confirm an address (works signed in or out), or choose a new password.
  if (name === 'verify' && params[0]) {
    const ok = await call('auth.verify', { token: params[0] }).then(() => true, (e) => { toast(e.message); return false; });
    if (ok) toast('Thanks, your email is confirmed.');
    history.replaceState(null, '', location.pathname + location.search + '#/');
  }
  // Shortcut for building the setup wizard (dev only): #/wizard opens it fresh every time.
  if (name === 'wizard') {
    const ok = await call('dev.wizard').then(() => true, () => false);
    history.replaceState(null, '', location.pathname + location.search + (ok ? '#/build' : '#/'));
    if (ok) { root.innerHTML = ''; }
    return route();
  }
  const status = await call('auth.status').catch(() => ({ loggedIn: false }));
  app.isAdmin = Boolean(status.admin);
  // Get started on the sales page always opens a new account, even when someone is signed in.
  if (!status.loggedIn || name === 'reset' || name === 'signup') {
    if (name === 'reset' && status.loggedIn) await call('auth.logout');
    document.documentElement.classList.remove('light-app', 'dark-app');
    root.innerHTML = '';
    return login.render(root, [], app);
  }
  if (!root.querySelector('#screen')) shell();
  await app.refresh();
  const done = app.overview.setup.done.includes(10);
  if (done) app.saveTimeZone();
  let screen = ROUTES[name];
  // Until setup is finished, setup is the only place to be.
  if (!screen || name === 'login' || (!done && name !== 'build')) {
    return app.go(done ? '#/journey' : '#/build');
  }
  // Setup only runs the first time. After that, answers are changed in Profile.
  if (done && name === 'build') return app.go('#/profile');
  document.body.classList.toggle('building', name === 'build');
  // Plum is for the sales page, sign-in and setup. The rest of the app is light and easy on the eyes.
  app.applyTheme(name !== 'build');
  // A fresh container per screen, so click handlers from earlier screens never pile up.
  const el = document.createElement('main');
  el.id = 'screen';
  root.querySelector('#screen').replaceWith(el);
  window.scrollTo(0, 0);
  try { await screen.render(el, params.map(decodeURIComponent), app, name); }
  catch (e) { el.innerHTML = `<div class="page"><div class="note alert">${esc(e.message)}</div></div>`; console.error(e); }
  paintNav();
  el.querySelector('h1')?.setAttribute('tabindex', '-1');
}

aw.onEvent((ev) => {
  if (ev.type === 'progress') document.querySelectorAll('[data-progress]').forEach((n) => { if (!n.dataset.progress || n.dataset.progress === ev.task) n.textContent = ev.text; });
  if (ev.type === 'batch') { toast('Your morning batch is ready.'); app.refresh(); }
});
window.addEventListener('hashchange', () => { document.querySelector('.drawer')?.remove(); document.querySelector('.modal-back')?.remove(); route(); });
route();
