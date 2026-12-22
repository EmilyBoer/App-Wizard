// Hosted Margo: one server, many people (npm run hosted).
//
// The desktop app and `npm run web` serve one person on their own computer. This server is
// for testers on the internet, so it adds what that needs:
//  - one session per browser (an HttpOnly cookie), each with its own createApi and its own
//    signed-in account. Nobody can see anyone else's data.
//  - sessions survive restarts and redeploys (stored hashed in <data>/hosted-sessions.json).
//  - actions that only make sense on your own computer are refused (saving a PDF to a path
//    on disk, the browser extension).
//  - outbound fetches can't reach the server's own network (job links and job sites are
//    typed in by users).
//  - a slow-down on repeated sign-in attempts, and basic security headers.
//
// Settings (environment variables):
//  PORT            port to listen on (hosting services set this)
//  HOST            address to listen on (default 0.0.0.0)
//  MARGO_DATA      where accounts and data live (default ./data); put it on a persistent disk
//  ANTHROPIC_API_KEY  the shared Claude key (never commit it)
//  MARGO_SECURE_COOKIES  "0" to allow plain http cookies (local testing only)
//  MARGO_PUBLIC_URL  the site's own address, e.g. https://margo.onrender.com (used in emailed links
//                    and the LinkedIn redirect; never taken from the request, so links can't be spoofed)
//  MARGO_ADMINS     comma-separated emails that see the owner's page (#/admin)
//  MARGO_SIGNUP     'invite' (default: only invited emails or invite links) or 'open'
//  LINKEDIN_CLIENT_ID, LINKEDIN_CLIENT_SECRET  turn on "Continue with LinkedIn" (server/linkedin.mjs)
//  RESEND_API_KEY, MARGO_MAIL_FROM  send reset and confirmation emails (core/mail.mjs)
//
// Pages: / is the sales page (renderer/site/), /app/ is Margo itself.

import { helpPage } from '../core/help.mjs';
import http from 'node:http';
import { zipFolder } from './zip.mjs';
import { fileURLToPath as _ftp } from 'node:url';
import _path from 'node:path';
const EXT_DIR = _path.resolve(_path.dirname(_ftp(import.meta.url)), '../extension');
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import net from 'node:net';
import { fileURLToPath } from 'node:url';
import { createApi } from '../core/api.mjs';
import { loadTeamKey } from '../core/teamkey.mjs';
import { makeMailer } from '../core/mail.mjs';
import { linkedInConfig, linkedInRoutes } from './linkedin.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../renderer');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.json': 'application/json', '.woff2': 'font/woff2' };
const COOKIE = 'margo_sid';
const SESSION_DAYS = 30;
const IDLE_MS = 2 * 60 * 60 * 1000; // drop an idle visitor's in-memory state after 2 hours (they stay signed in)
// Actions that read or write paths on the computer running Margo, or talk to the browser extension.
const EXT_METHODS = { fill: 'ext.fill', answer: 'ext.answer', submitted: 'ext.submitted' };
const REFUSED = new Set(['docs.pdfSaved', 'ext.token', 'ext.fill', 'ext.answer', 'ext.submitted', 'dev.skip', 'dev.finishSetup', 'dev.wizard']);
// Sign-ins get a fresh session id. Limited ones are slowed down after 10 tries in 15 minutes.
const AUTH = new Set(['auth.login', 'auth.create', 'auth.reset']);
const LIMITED = new Set(['auth.waitlist', 'feedback.send', ...AUTH, 'auth.requestReset', 'auth.verify']);

export function startHosted({ base, port = 8080, host = '0.0.0.0', fetchImpl = fetch, claudeFactory, now, secureCookies = true, guardFetch = true, publicUrl, linkedin = linkedInConfig(), mailer, linkedInFetch, signup = process.env.MARGO_SIGNUP === 'open' ? 'open' : 'invite', admins = String(process.env.MARGO_ADMINS || '').split(',').map((x) => x.trim()).filter(Boolean) } = {}) {
  fs.mkdirSync(base, { recursive: true });
  const safe = guardFetch ? safeFetch(fetchImpl) : fetchImpl;
  const sessionsFile = path.join(base, 'hosted-sessions.json');
  const readSessions = () => { try { return JSON.parse(fs.readFileSync(sessionsFile, 'utf8')); } catch { return {}; } };
  const writeSessions = (all) => { fs.writeFileSync(sessionsFile, JSON.stringify(all), { mode: 0o600 }); };
  const hash = (sid) => crypto.createHash('sha256').update(sid).digest('hex');
  const live = new Map(); // sid -> { api, listeners, seen }
  let li; // LinkedIn routes, set up once the port is known
  let actualPort = port;
  const origin = () => (publicUrl || `http://localhost:${actualPort}`).replace(/\/$/, '');
  const mail = mailer || makeMailer({ fetchImpl: safe });

  // Pairing codes for the browser extension: hash of the code -> account id. Written when Margo makes a code.
  const extFile = path.join(base, 'ext-pairings.json');
  const extIndex = () => { try { return JSON.parse(fs.readFileSync(extFile, 'utf8')); } catch { return {}; } };
  const pairExt = (tok, accountId) => { const all = Object.fromEntries(Object.entries(extIndex()).filter(([, a]) => a !== accountId)); all[hash(tok)] = accountId; fs.writeFileSync(extFile, JSON.stringify(all), { mode: 0o600 }); };
  // A fresh look at the account for every extension request, so it always sees the latest code and answers.
  const extApi = (accountId) => {
    const a = createApi({ base, fetchImpl: safe, ...(claudeFactory ? { claudeFactory } : {}), ...(now ? { now } : {}), persistSession: false, hosted: true, appUrl: `${origin()}/app/` });
    return a.restore(accountId) ? a : null;
  };

  const visitor = (sid) => {
    let v = live.get(sid);
    if (!v) {
      const listeners = new Set();
      const api = createApi({ base, fetchImpl: safe, ...(claudeFactory ? { claudeFactory } : {}), ...(now ? { now } : {}), persistSession: false, hosted: true, signup, admins, appUrl: `${origin()}/app/`, linkedin: Boolean(linkedin), mailer: mail, onEvent: (e) => { for (const l of listeners) l.write(`data: ${JSON.stringify(e)}\n\n`); } });
      const saved = readSessions()[hash(sid)];
      if (saved && Date.now() - saved.seen < SESSION_DAYS * 864e5) api.restore(saved.accountId, saved.epoch || 0);
      v = { api, listeners, seen: Date.now() };
      live.set(sid, v);
    }
    v.seen = Date.now();
    return v;
  };
  const remember = (sid, session) => { const all = readSessions(); all[hash(sid)] = { accountId: session.account.id, epoch: session.epoch || 0, seen: Date.now() }; writeSessions(prune(all)); };
  const forget = (sid) => { const all = readSessions(); delete all[hash(sid)]; writeSessions(all); };
  const prune = (all) => Object.fromEntries(Object.entries(all).filter(([, s]) => Date.now() - s.seen < SESSION_DAYS * 864e5));
  const touch = (sid, v) => { if (!v.api.session) return; const all = readSessions(); const k = hash(sid); if (all[k] && Date.now() - all[k].seen > 6 * 3600e3) { all[k].seen = Date.now(); writeSessions(all); } };

  // Slow down repeated sign-in attempts: 10 per 15 minutes per address.
  const attempts = new Map();
  const tooMany = (ip) => { const t = Date.now(); const list = (attempts.get(ip) || []).filter((x) => t - x < 15 * 60e3); list.push(t); attempts.set(ip, list); return list.length > 10; };

  // The morning check on the website (December 22): every few minutes, each account whose morning hour has
  // come in its own time zone gets its run, once a day. One at a time, so the Claude bill stays calm.
  let morningBusy = false;
  const localDay = (d, tz) => { try { return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d); } catch { return d.toISOString().slice(0, 10); } };
  const localHour = (d, tz) => { try { return Number(new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: 'numeric', hourCycle: 'h23' }).format(d)); } catch { return d.getUTCHours(); } };
  const morning = async () => {
    if (morningBusy) return; morningBusy = true;
    try {
      let list = []; try { list = JSON.parse(fs.readFileSync(path.join(base, 'accounts.json'), 'utf8')); } catch {}
      for (const acct of list) {
        const a = createApi({ base, fetchImpl: safe, ...(claudeFactory ? { claudeFactory } : {}), ...(now ? { now } : {}), persistSession: false, hosted: true, appUrl: `${origin()}/app/` });
        if (!a.restore(acct.id)) continue;
        const st = a.store().get('settings'); const setup = a.store().get('setup');
        if (!st.morningOn || !(setup?.done || []).includes(10)) continue;
        const tz = st.timeZone || 'America/Los_Angeles', t = now ? now() : new Date();
        const last = st.lastBatch?.at ? localDay(new Date(st.lastBatch.at), tz) : null;
        if (localHour(t, tz) < Number(st.morningHour ?? 7) || last === localDay(t, tz)) continue;
        try { await a.call('batch.run', { reason: 'morning' }); } catch (e) { console.error('Morning run', acct.id, e.message); }
      }
    } finally { morningBusy = false; }
  };
  const morningTimer = setInterval(morning, 5 * 60e3); morningTimer.unref();
  setTimeout(morning, 30e3).unref();

  const sweep = setInterval(() => {
    const t = Date.now();
    for (const [sid, v] of live) if (t - v.seen > IDLE_MS && !v.listeners.size) live.delete(sid);
    for (const [ip, list] of attempts) if (!list.some((x) => t - x < 15 * 60e3)) attempts.delete(ip);
  }, 10 * 60e3);
  sweep.unref();

  const server = http.createServer(async (req, res) => {
    const headers = { 'x-content-type-options': 'nosniff', 'referrer-policy': 'same-origin', 'x-frame-options': 'DENY', 'content-security-policy': "frame-ancestors 'none'" };
    const url = new URL(req.url, 'http://localhost');
    try {
      if (url.pathname === '/margo-extension.zip') { res.writeHead(200, { 'content-type': 'application/zip', 'content-disposition': 'attachment; filename="margo-extension.zip"', 'cache-control': 'no-cache' }); return res.end(zipFolder(EXT_DIR)); }
      if (url.pathname === '/healthz') return send(res, 200, { ok: true }, headers);
      // The browser extension (December 22: on the website too). It signs in with its pairing code, never a
      // cookie: the code maps to one account, and only the fill, answer and submitted actions are open to it.
      if (url.pathname.startsWith('/ext/')) {
        const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type, x-app-wizard-token', 'access-control-allow-methods': 'GET, POST, OPTIONS' };
        if (req.method === 'OPTIONS') { res.writeHead(204, cors); return res.end(); }
        const tok = String(req.headers['x-app-wizard-token'] || '');
        const accountId = /^[a-f0-9]{32}$/.test(tok) ? extIndex()[hash(tok)] : null;
        if (url.pathname === '/ext/ping') return send(res, 200, { ok: true, app: 'Margo', loggedIn: Boolean(accountId) }, cors);
        const method = EXT_METHODS[url.pathname.slice(5)];
        if (!method) return send(res, 404, { error: 'Unknown' }, cors);
        if (req.method !== 'POST') return send(res, 405, { error: 'Use POST.' }, cors);
        if (!accountId) return send(res, 403, { error: 'Pair the extension first: in Margo, open Extension and copy your pairing code.' }, cors);
        const api = extApi(accountId);
        if (!api || api.store().get('settings').extensionToken !== tok) return send(res, 403, { error: 'That pairing code is out of date. Copy a fresh one from Margo’s Extension page.' }, cors);
        return send(res, 200, await api.call(method, await body(req)), cors);
      }

      let sid = cookie(req, COOKIE);
      if (!sid || !/^[A-Za-z0-9_-]{43}$/.test(sid)) sid = null;
      const setCookie = (value) => { headers['set-cookie'] = `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_DAYS * 86400}${secureCookies ? '; Secure' : ''}`; };
      if (!sid) { sid = crypto.randomBytes(32).toString('base64url'); setCookie(sid); }

      if (url.pathname.startsWith('/auth/linkedin/')) {
        const handled = await li(req, res, url, '/app/', async (_req, profile) => {
          live.delete(sid); forget(sid);
          sid = crypto.randomBytes(32).toString('base64url'); setCookie(sid);
          const v = visitor(sid);
          const r = v.api.signInLinkedIn(profile);
          remember(sid, v.api.session);
          return { ...r, headers: { ...headers } };
        }, headers);
        if (handled !== false) return;
      }

      if (url.pathname === '/events') {
        const v = visitor(sid);
        res.writeHead(200, { ...headers, 'content-type': 'text/event-stream', 'cache-control': 'no-cache', connection: 'keep-alive' });
        res.write(': hi\n\n');
        v.listeners.add(res); req.on('close', () => v.listeners.delete(res));
        return;
      }

      if (url.pathname.startsWith('/api/')) {
        if (req.method !== 'POST') return send(res, 405, { error: 'Use POST.' }, headers);
        if (!/^application\/json\b/.test(req.headers['content-type'] || '')) return send(res, 415, { error: 'Send JSON.' }, headers);
        const method = decodeURIComponent(url.pathname.slice(5));
        if (REFUSED.has(method)) return send(res, 400, { error: 'That only works in the desktop app.' }, headers);
        const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
        if (LIMITED.has(method) && tooMany(ip)) return send(res, 429, { error: 'Too many tries. Wait a few minutes, then try again.' }, headers);
        const args = await body(req);
        let v = visitor(sid);
        if (AUTH.has(method)) {
          // A fresh session id on every sign-in, so an id set before signing in can't be reused.
          live.delete(sid); forget(sid);
          sid = crypto.randomBytes(32).toString('base64url'); setCookie(sid);
          v = visitor(sid);
        }
        let result;
        try { result = await v.api.call(method, args); }
        catch (err) { if (AUTH.has(method)) throw Object.assign(err, { name: 'UserError' }); throw err; }
        if (method === 'ext.pairing' && v.api.session && result?.token) { pairExt(result.token, v.api.session.account.id); result = { code: result.code, hosted: true }; }
        if ((AUTH.has(method) || method === 'auth.changePassword') && v.api.session) remember(sid, v.api.session);
        else if (method === 'auth.logout') { forget(sid); live.delete(sid); }
        else touch(sid, v);
        return send(res, 200, { result: result ?? null }, headers);
      }

      // / is the sales page; /app/ is Margo.
      // Public help page (December 22): every question with FAQ markup, so people searching them find us.
      if (url.pathname === '/help' || url.pathname === '/help/') { res.writeHead(200, { ...headers, 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=300' }); return res.end(helpPage({ origin: process.env.MARGO_PUBLIC_URL || '' })); }
      if (url.pathname === '/app') { res.writeHead(301, { ...headers, location: '/app/' }); return res.end(); }
      let file;
      if (url.pathname.startsWith('/app/')) file = staticFile(ROOT, url.pathname.slice(4), 'index.html');
      else file = staticFile(path.join(ROOT, 'site'), url.pathname, 'index.html');
      res.writeHead(200, { ...headers, 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-cache' });
      fs.createReadStream(file).pipe(res);
    } catch (err) {
      const user = err.name === 'UserError' || err.name === 'ClaudeError';
      if (!user) console.error(err);
      send(res, user ? 400 : 500, { error: user ? err.message : 'Something went wrong on our side. Try again in a moment.' }, headers);
    }
  });


  return new Promise((resolve, reject) => {
    li = linkedInRoutes({ config: linkedin, publicUrl: origin, fetchImpl: linkedInFetch || safe });
    server.once('error', reject);
    server.listen(port, host, () => { actualPort = server.address().port; resolve({ server, port: actualPort, close: () => { clearInterval(sweep); return new Promise((r) => server.close(r)); } }); });
  });
}

// ----- outbound fetches can't reach private networks -----
export function isPrivateAddress(ip) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number);
    return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 198 && (b === 18 || b === 19)) || a >= 224;
  }
  const x = ip.toLowerCase();
  if (x.startsWith('::ffff:')) return isPrivateAddress(x.slice(7));
  return x === '::' || x === '::1' || /^f[cd]/.test(x) || /^fe[89ab]/.test(x) || /^ff/.test(x);
}

export function safeFetch(fetchImpl = fetch, lookup = (h) => dns.lookup(h, { all: true })) {
  const check = async (u) => {
    const url = new URL(u);
    if (!['http:', 'https:'].includes(url.protocol)) throw Object.assign(new Error('Only web addresses (http or https) work here.'), { name: 'UserError' });
    const host = url.hostname.replace(/^\[|\]$/g, '');
    const addrs = net.isIP(host) ? [{ address: host }] : await lookup(host);
    if (!addrs.length || addrs.some((a) => isPrivateAddress(a.address))) throw Object.assign(new Error('We can’t open that address.'), { name: 'UserError' });
  };
  return async (input, opts = {}) => {
    let target = typeof input === 'string' ? input : input.url;
    for (let hop = 0; hop < 6; hop++) {
      await check(target);
      const res = await fetchImpl(target, { ...opts, redirect: 'manual' });
      if (![301, 302, 303, 307, 308].includes(res.status) || !res.headers?.get?.('location')) return res;
      target = new URL(res.headers.get('location'), target).toString();
      if (res.status === 303) opts = { ...opts, method: 'GET', body: undefined };
    }
    throw Object.assign(new Error('That address redirects too many times.'), { name: 'UserError' });
  };
}

// A file under root for a URL path, or the fallback page. Never escapes root.
export function staticFile(root, urlPath, fallback) {
  let rel = decodeURIComponent(urlPath || '/');
  if (rel.endsWith('/')) rel += 'index.html';
  const file = path.normalize(path.join(root, rel));
  if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) return path.join(root, fallback);
  return file;
}

function cookie(req, name) {
  const m = String(req.headers.cookie || '').split(/;\s*/).find((c) => c.startsWith(name + '='));
  return m ? decodeURIComponent(m.slice(name.length + 1)) : null;
}
function send(res, status, obj, headers = {}) { res.writeHead(status, { ...headers, 'content-type': 'application/json' }); res.end(JSON.stringify(obj)); }
function body(req) {
  return new Promise((resolve, reject) => {
    const chunks = []; let size = 0;
    req.on('data', (c) => { size += c.length; if (size > 80 * 1024 * 1024) { reject(Object.assign(new Error('That file is too big.'), { name: 'UserError' })); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}); } catch { reject(Object.assign(new Error('That request was garbled.'), { name: 'UserError' })); } });
  });
}

// Run directly: node server/hosted.mjs
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  loadTeamKey(path.join(path.dirname(fileURLToPath(import.meta.url)), '..'));
  const base = path.resolve(process.env.MARGO_DATA || './data');
  const s = await startHosted({ base, port: Number(process.env.PORT || 8080), host: process.env.HOST || '0.0.0.0', secureCookies: process.env.MARGO_SECURE_COOKIES !== '0', publicUrl: process.env.MARGO_PUBLIC_URL });
  console.log(`Margo (hosted) on port ${s.port}, data in ${base}`);
  for (const [ok, msg] of [[process.env.ANTHROPIC_API_KEY, 'no Claude key set (ANTHROPIC_API_KEY)'], [process.env.MARGO_PUBLIC_URL, 'MARGO_PUBLIC_URL not set: emailed links and LinkedIn will use localhost'], [linkedInConfig(), 'LinkedIn sign-in off (LINKEDIN_CLIENT_ID / LINKEDIN_CLIENT_SECRET)'], [process.env.RESEND_API_KEY && process.env.MARGO_MAIL_FROM, 'email not set up: reset and confirm links go to this log (RESEND_API_KEY / MARGO_MAIL_FROM)']]) if (!ok) console.log(`  - ${msg}`);
}
