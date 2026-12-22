// The hosted server: many people on one server, each kept apart.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { startHosted, isPrivateAddress, safeFetch } from '../server/hosted.mjs';
import { fakeClaude, fakeFetch, tmpDir } from './helpers.mjs';

const start = (base) => startHosted({ base, port: 0, host: '127.0.0.1', fetchImpl: fakeFetch(), claudeFactory: fakeClaude(), secureCookies: false, guardFetch: false, signup: 'open' });

// A tiny browser: keeps its own cookie, like a separate person's laptop.
function browser(port) {
  let jar = '';
  const call = async (method, args = {}) => {
    const res = await fetch(`http://127.0.0.1:${port}/api/${method}`, { method: 'POST', headers: { 'content-type': 'application/json', ...(jar ? { cookie: jar } : {}) }, body: JSON.stringify(args) });
    const set = res.headers.get('set-cookie');
    if (set) jar = set.split(';')[0];
    const body = await res.json();
    return { status: res.status, ...body, cookie: set };
  };
  return { call, get jar() { return jar; }, set jar(v) { jar = v; } };
}

test('two people on one server never see each other’s data', async () => {
  const base = tmpDir();
  const s = await start(base);
  try {
    const a = browser(s.port), b = browser(s.port);
    assert.equal((await a.call('auth.create', { name: 'Ana One', email: 'ana@example.com', password: 'password-one' })).status, 200);
    assert.equal((await b.call('auth.create', { name: 'Ben Two', email: 'ben@example.com', password: 'password-two' })).status, 200);
    await a.call('profile.setContact', { phone: '555-0001' });
    const pa = await a.call('profile.get'), pb = await b.call('profile.get');
    assert.equal(pa.result.contact.name, 'Ana One');
    assert.equal(pb.result.contact.name, 'Ben Two');
    assert.notEqual(pb.result.contact.phone, '555-0001');
    assert.equal((await a.call('auth.status')).result.account.email, 'ana@example.com');
    assert.equal((await b.call('auth.status')).result.account.email, 'ben@example.com');
    // A stranger with no cookie is not signed in as either of them.
    const c = browser(s.port);
    assert.equal((await c.call('auth.status')).result.loggedIn, false);
    assert.equal((await c.call('profile.get')).status, 400);
  } finally { await s.close(); }
});

test('cookies are HttpOnly, a new id is issued at sign-in, and sign-out ends the session', async () => {
  const s = await start(tmpDir());
  try {
    const a = browser(s.port);
    const first = await a.call('auth.status');
    assert.match(first.cookie, /HttpOnly/); assert.match(first.cookie, /SameSite=Lax/);
    const before = a.jar;
    const created = await a.call('auth.create', { name: 'Ana', email: 'ana@example.com', password: 'password-one' });
    assert.ok(created.cookie && a.jar !== before, 'sign-in rotates the session id');
    // The old id is worth nothing.
    const thief = browser(s.port); thief.jar = before;
    assert.equal((await thief.call('auth.status')).result.loggedIn, false);
    await a.call('auth.logout');
    assert.equal((await a.call('auth.status')).result.loggedIn, false);
  } finally { await s.close(); }
});

test('people stay signed in after the server restarts (a redeploy)', async () => {
  const base = tmpDir();
  let s = await start(base);
  const a = browser(s.port);
  await a.call('auth.create', { name: 'Ana', email: 'ana@example.com', password: 'password-one' });
  await s.close();
  s = await start(base);
  try {
    const again = browser(s.port); again.jar = a.jar;
    assert.equal((await again.call('auth.status')).result.account.email, 'ana@example.com');
    const stored = fs.readFileSync(path.join(base, 'hosted-sessions.json'), 'utf8');
    assert.ok(!stored.includes(a.jar.split('=')[1]), 'session ids are stored hashed');
  } finally { await s.close(); }
});

test('desktop-only actions are refused; the extension works only with a pairing code', async () => {
  const s = await start(tmpDir());
  try {
    const a = browser(s.port);
    await a.call('auth.create', { name: 'Ana', email: 'ana@example.com', password: 'password-one' });
    const r = await a.call('docs.pdfSaved', { id: 'x', file: '/etc/passwd' });
    assert.equal(r.status, 400);
    assert.match(r.error, /desktop app/);
    assert.equal((await a.call('ext.token')).status, 400, 'the bare token is never handed out on the website');
    const base = `http://127.0.0.1:${s.port}`;
    const ext = (p, tok, body = {}) => fetch(`${base}/ext/${p}`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-app-wizard-token': tok }, body: JSON.stringify(body) });
    assert.equal((await (await fetch(`${base}/ext/ping`)).json()).loggedIn, false);
    assert.equal((await ext('fill', '0'.repeat(32), { url: 'https://example.com' })).status, 403);
    const pair = await a.call('ext.pairing');
    const [site, tok] = pair.result.code.split('|');
    assert.match(site, /^http:\/\/(localhost|127\.0\.0\.1)/);
    assert.equal(pair.result.token, undefined, 'the code is shown once, as the code');
    assert.equal((await (await fetch(`${base}/ext/ping`, { headers: { 'x-app-wizard-token': tok } })).json()).loggedIn, true);
    const fill = await (await ext('fill', tok, { url: 'https://example.com/apply' })).json();
    assert.equal(fill.fields.fullName, 'Ana');
    // A new code retires the old one.
    const fresh = (await a.call('ext.pairing', { reset: true })).result.code.split('|')[1];
    assert.equal((await ext('fill', tok, { url: 'https://example.com' })).status, 403);
    assert.equal((await ext('fill', fresh, { url: 'https://example.com' })).status, 200);
    const zip = await fetch(`${base}/margo-extension.zip`);
    assert.equal(zip.headers.get('content-type'), 'application/zip');
    assert.equal(Buffer.from(await zip.arrayBuffer()).readUInt32LE(0), 0x04034b50);
  } finally { await s.close(); }
});

test('repeated sign-in attempts are slowed down', async () => {
  const s = await start(tmpDir());
  try {
    const a = browser(s.port);
    let last;
    for (let i = 0; i < 12; i++) last = await a.call('auth.login', { email: 'nobody@example.com', password: 'wrong-password' });
    assert.equal(last.status, 429);
  } finally { await s.close(); }
});

test('outbound fetches can’t reach private networks', async () => {
  for (const ip of ['127.0.0.1', '10.0.0.5', '169.254.169.254', '192.168.1.1', '172.20.0.1', '::1', 'fd00::1', '::ffff:127.0.0.1', '0.0.0.0']) assert.ok(isPrivateAddress(ip), ip);
  for (const ip of ['8.8.8.8', '104.18.0.1', '2606:4700::1111']) assert.ok(!isPrivateAddress(ip), ip);
  const calls = [];
  const fakeNet = async (url) => { calls.push(url); return url.includes('redirect') ? { status: 302, headers: new Headers({ location: 'http://169.254.169.254/latest' }) } : { status: 200, headers: new Headers() }; };
  const lookup = async (h) => [{ address: h === 'inside.test' ? '10.1.2.3' : '93.184.216.34' }];
  const f = safeFetch(fakeNet, lookup);
  assert.equal((await f('https://jobs.example.com/x')).status, 200);
  await assert.rejects(f('http://inside.test/'), /can’t open/);
  await assert.rejects(f('http://127.0.0.1:8080/'), /can’t open/);
  await assert.rejects(f('file:///etc/passwd'), /Only web addresses/);
  await assert.rejects(f('https://jobs.example.com/redirect'), /can’t open/, 'a redirect into the private network is caught');
  assert.equal(calls.filter((c) => c.includes('169.254')).length, 0);
});

test('hosted: invite-only sign-up, waitlist, feedback and the owner page', async () => {
  const { createApi } = await import('../core/api.mjs');
  const { tmpDir: tmp, fakeClaude: fc, fakeFetch: ff } = await import('./helpers.mjs');
  const base = tmp();
  const owner = createApi({ base, fetchImpl: ff(), claudeFactory: fc(), hosted: true, persistSession: false, admins: ['emily@example.com'], appUrl: 'https://margo.test/app/' });
  // The owner (MARGO_ADMINS) can make her account without an invite.
  await owner.call('auth.create', { name: 'Emily', email: 'emily@example.com', password: 'longenough' });
  const inv = await owner.call('admin.invite', { email: '' });
  assert.match(inv.link, /#\/signup\?invite=/);
  const guest = createApi({ base, fetchImpl: ff(), claudeFactory: fc(), hosted: true, persistSession: false });
  await assert.rejects(guest.call('auth.create', { name: 'Stranger', email: 'stranger@example.com', password: 'longenough' }), /invite-only/);
  await guest.call('auth.waitlist', { email: 'stranger@example.com' });
  await guest.call('auth.create', { name: 'Tester', email: 'tester@example.com', password: 'longenough', invite: inv.token });
  await assert.rejects(guest.call('admin.overview'), /owner/);
  await guest.call('feedback.send', { page: 'Journey', section: 'New matches', text: 'The button did nothing.' });
  const o = await owner.call('admin.overview');
  assert.equal(o.users.length, 2);
  assert.equal(o.users.find((u) => u.email === 'tester@example.com').plan, 'invited');
  assert.equal(o.waitlist[0].email, 'stranger@example.com');
  assert.equal(o.feedback[0].page, 'Journey');
  assert.equal(o.invites.find((i) => i.token === inv.token).usedBy != null, true);
});

test('hosted: sign-in problems show their real message, not "something went wrong"', async () => {
  const s = await start(tmpDir());
  try {
    const a = browser(s.port);
    await a.call('auth.create', { name: 'Emily', email: 'emily@example.com', password: 'longenough' });
    const b = browser(s.port);
    const wrong = await b.call('auth.login', { email: 'emily@example.com', password: 'nope-nope-nope' });
    assert.equal(wrong.status, 400); assert.match(wrong.error, /don't match/);
    const taken = await b.call('auth.create', { name: 'Emily', email: 'emily@example.com', password: 'longenough' });
    assert.equal(taken.status, 400); assert.match(taken.error, /already an account/);
  } finally { s.close(); }
});
