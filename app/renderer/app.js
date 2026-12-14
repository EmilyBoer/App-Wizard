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

const root = document.getElementById('app');
const NAV = [['Profile', '#/profile'], ['Journey', '#/journey'], ['Interviews', '#/interviews'], ['Documents', '#/documents'], ['Extension', '#/extension'], ['Account', '#/account'], ['Help', '#/help']];
const ROUTES = { admin, login, account, setup, build: builder, extension: extensionPage, journey: dashboard, dashboard, tracker: dashboard, job, interviews, interview: interviews, documents, doc: documents, profile, help };

export const app = {
  overview: null,
  async refresh() { try { app.overview = await call('app.overview'); paintNav(); } catch {} return app.overview; },
  go(hash) { if (location.hash === hash) route(); else location.hash = hash; },
  openChat(jobId, starter) { chat.open({ jobId, app, starter }); },
};
// Light or dark inside the app. Remembered in this browser; light unless someone picks dark.
app.theme = () => { try { return localStorage.getItem('margo-theme') === 'dark' ? 'dark' : 'light'; } catch { return 'light'; } };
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
  const heads = [...new Set([...screen.querySelectorAll('h1, h2, h3')].map((h) => h.textContent.trim()).filter((t) => t && t.length < 80))].slice(0, 30);
  modal(`<h2>Tell us what’s up</h2><p class="muted small">You’re on <b>${esc(pageName)}</b>. Pick the part of the page, then tell us what happened. Talking is fine.</p>
<div class="row" role="group" aria-label="What kind">${[['problem', 'Something’s wrong'], ['idea', 'An idea'], ['love', 'Something I love']].map(([k, l], i) => chip(l, i === 0, `data-kind="${k}"`)).join('')}</div>
<label class="field">Which part of the page?<select id="fb-sec">${heads.map((h) => `<option>${esc(h)}</option>`).join('')}<option>Somewhere else on this page</option></select></label>
<label class="field">What happened?<textarea id="fb-text" style="min-height:120px" placeholder="What you did, what you expected, and what happened instead."></textarea></label>
<div class="row" id="fb-speak"></div>
<div class="row"><button class="btn primary" id="fb-send">Send it</button><button class="btn" data-close>Cancel</button></div>`, { onMount: (m, close) => {
    const sp = m.querySelector('#fb-speak');
    if (canSpeak()) sp.append(micButton(m.querySelector('#fb-text'))); else sp.innerHTML = `<span class="tiny muted">Rather talk? ${esc(dictateHint().replace(/^p/, 'P'))}.</span>`;
    m.querySelectorAll('[data-kind]').forEach((c) => (c.onclick = () => m.querySelectorAll('[data-kind]').forEach((x) => x.setAttribute('aria-pressed', String(x === c)))));
    m.querySelector('#fb-send').onclick = async () => {
      try {
        await call('feedback.send', { page: pageName, section: m.querySelector('#fb-sec').value, kind: m.querySelector('[data-kind][aria-pressed="true"]')?.dataset.kind, text: m.querySelector('#fb-text').value });
        close(); toast('Thank you. We read every one.');
      } catch (e) { toast(e.message, true); }
    };
  } });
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
    return `<a href="${h}" class="${isOn ? 'on' : ''}" ${isOn ? 'aria-current="page"' : ''}>${n}${badge[n] ? `<span class="count">${badge[n]}</span>` : ''}${n === 'Extension' ? ' <span class="soon">soon</span>' : ''}${n === 'Claude' && !o.hasKey ? ' <span class="count">!</span>' : ''}</a>`;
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
