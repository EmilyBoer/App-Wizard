import { call, esc, tag, toast, on, act } from '../lib.js';

// The owner's page: everyone who signed up, who's paying, what they've done, invites, the waitlist and beta feedback.
// Only owners see it (MARGO_ADMINS on the hosted site; anyone on your own computer).
export async function render(root) {
  let tab = sessionStorage.getItem('margo-admin-tab') || 'feedback';
  const paint = async () => {
    let o;
    try { o = await call('admin.overview'); } catch (e) { root.innerHTML = `<div class="page"><div class="note alert">${esc(e.message)}</div></div>`; return; }
    const day = (iso) => (iso ? new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '');
    const ago = (iso) => { if (!iso) return 'Never'; const m = Math.round((Date.now() - Date.parse(iso)) / 60000); return m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} days ago`; };
    const paid = o.users.filter((u) => u.plan === 'paid').length;
    const active7 = o.users.filter((u) => u.lastActive && Date.now() - Date.parse(u.lastActive) < 7 * 864e5).length;
    const openFb = o.feedback.filter((f) => f.status !== 'done');
    const TABS = [['feedback', `Feedback (${openFb.length})`], ['users', `People (${o.users.length})`], ['invites', `Invites (${o.invites.filter((i) => !i.usedBy).length})`], ['waitlist', `Waitlist (${o.waitlist.length})`]];
    root.innerHTML = `<div class="page">
<div class="head"><div><h1>Owner</h1><p class="muted">Everyone using Margo, what they’re doing, and what they’re telling you. Sign-up is ${o.signup === 'invite' ? '<b>invite-only</b>' : '<b>open to anyone</b>'}.</p></div></div>
<div class="grid">${[['People', o.users.length], ['Paying', paid], ['Active this week', active7], ['Finished setup', o.users.filter((u) => u.setupDone).length], ['Open feedback', openFb.length]].map(([l, n]) => `<div class="stat"><span class="small muted">${l}</span><b>${n}</b></div>`).join('')}</div>
<div class="row" role="tablist">${TABS.map(([k, l]) => `<button class="chip" role="tab" aria-pressed="${tab === k}" data-act="tab" data-t="${k}">${esc(l)}</button>`).join('')}</div>
${tab === 'feedback' ? (o.feedback.length ? `<div class="list">${o.feedback.map((f) => `<div class="item" style="align-items:flex-start">${tag(f.kind === 'idea' ? 'Idea' : f.kind === 'love' ? 'Love' : 'Problem', f.kind === 'problem' ? 'att' : 'info')}<div class="grow"><div><b>${esc(f.page)}</b> · ${esc(f.section)}</div><div style="white-space:pre-wrap">${esc(f.text)}</div><div class="small muted">${esc(f.name || 'Signed out')} ${f.email ? `· ${esc(f.email)}` : ''} · ${day(f.at)}</div></div><button class="btn small ${f.status === 'done' ? '' : 'secondary'}" data-act="fb" data-id="${f.id}" data-s="${f.status === 'done' ? 'new' : 'done'}">${f.status === 'done' ? 'Reopen' : 'Done'}</button></div>`).join('')}</div>` : '<div class="empty"><b>No feedback yet.</b><span class="muted small">Testers send it with the Feedback button at the top of every page.</span></div>') : ''}
${tab === 'users' ? `<div class="scrollx"><table class="t"><thead><tr><th>Person</th><th>Plan</th><th>Joined</th><th>Last active</th><th>Setup</th><th>Applied</th><th>Interviews</th><th>Files made</th></tr></thead><tbody>
${o.users.map((u) => `<tr><td><b>${esc(u.name)}</b><br><span class="small muted">${esc(u.email)}${u.verified ? '' : ' · not confirmed'}${u.linkedin ? ' · LinkedIn' : ''}</span></td><td>${tag(u.plan === 'paid' ? 'Paying' : u.plan === 'invited' ? 'Invited' : u.plan === 'owner' ? 'Owner' : 'None', u.plan === 'paid' ? 'good' : 'muted')}</td><td class="small">${day(u.created)}</td><td class="small">${ago(u.lastActive)}</td><td class="small">${u.setupDone ? 'Done' : `Step ${u.setupStep}`}</td><td>${u.applied}</td><td>${u.interviews}</td><td>${u.docs}</td></tr>`).join('')}</tbody></table></div>` : ''}
${tab === 'invites' ? `<section class="card stack"><h2>Invite someone</h2><p class="small muted">Add their email so only they can use it, or leave it empty for a one-time link you can send anyone.</p><div class="row"><input type="email" id="inv-email" placeholder="their@email.com (optional)" style="flex:1 1 260px"><button class="btn primary" data-act="invite" data-busy="Making…">Make an invite link</button></div><div id="inv-out"></div></section>
<div class="list">${o.invites.map((i) => `<div class="item"><div class="grow"><div>${esc(i.email || 'Anyone with the link')}</div><div class="small muted">Made ${day(i.created)}${i.usedBy ? ` · used ${day(i.usedAt)}` : ' · not used yet'}</div></div>${i.usedBy ? tag('Used', 'muted') : tag('Open', 'good')}</div>`).join('') || '<div class="item muted">No invites yet.</div>'}</div>` : ''}
${tab === 'waitlist' ? `<div class="list">${o.waitlist.map((w) => `<div class="item"><div class="grow"><div><b>${esc(w.name || w.email)}</b> ${w.name ? `<span class="small muted">${esc(w.email)}</span>` : ''}</div>${w.note ? `<div class="small">${esc(w.note)}</div>` : ''}<div class="small muted">${day(w.at)}</div></div><button class="btn small secondary" data-act="invitewl" data-email="${esc(w.email)}" data-busy="Making…">Invite</button></div>`).join('') || '<div class="item muted">Nobody on the waitlist yet.</div>'}</div>` : ''}
<p class="tiny muted">Paying users show up here once payments are switched on.</p>
</div>`;
  };
  const showLink = async (email) => {
    const inv = await call('admin.invite', { email });
    await navigator.clipboard?.writeText(inv.link).catch(() => {});
    toast('Invite link copied. Send it to them.');
    tab = 'invites'; sessionStorage.setItem('margo-admin-tab', tab); await paint();
    const out = root.querySelector('#inv-out'); if (out) out.innerHTML = `<div class="note">Link for ${esc(email || 'anyone')}: <a href="${esc(inv.link)}">${esc(inv.link)}</a></div>`;
  };
  on(root, {
    tab: (b) => { tab = b.dataset.t; sessionStorage.setItem('margo-admin-tab', tab); paint(); },
    fb: async (b) => { await call('admin.feedbackStatus', { id: b.dataset.id, status: b.dataset.s }); paint(); },
    invite: (b) => act(b, () => showLink(root.querySelector('#inv-email').value.trim())),
    invitewl: (b) => act(b, () => showLink(b.dataset.email)),
  });
  paint();
}
