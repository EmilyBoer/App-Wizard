import test from 'node:test';
import assert from 'node:assert/strict';
import { newApi } from './helpers.mjs';
const b64 = (t) => Buffer.from(t).toString('base64');
async function setUpUser(api) {
  await api.call('auth.create', { name: 'Jordan Lee', email: 'jordan@example.com', password: 'longenough' });
  await api.call('materials.add', { files: [{ name: 'resume.txt', data: b64('RESUME Jordan Lee') }, { name: 'LinkedIn.txt', data: b64('LINKEDIN profile') }, { name: 'lumen-job.txt', data: b64('JOB POSTING Content Strategist') }] });
  await api.call('profile.build');
}

test('swap jobs and lines on a tailored resume: tailored wording kept, added lines word for word from the vault', async () => {
  const { api } = newApi();
  await setUpUser(api);
  await api.call('want.save', { titles: ['Website Manager'] });
  await api.call('sites.add', { url: 'https://boards.greenhouse.io/lumen' });
  await api.call('jobs.refresh');
  const job = (await api.call('jobs.list')).jobs.find((j) => j.title === 'Website Manager');
  const { resume } = await api.call('docs.make', { jobId: job.id });
  const c = await api.call('docs.content', { id: resume.id });
  assert.ok(c.roles.length >= 2);
  const [first, second] = c.roles;
  // Drop the second job, and in the first keep one line that was on and add one that was off (if any).
  const keep = first.bullets.filter((b) => b.on).slice(0, 1).map((b) => b.id);
  const extra = first.bullets.find((b) => !b.on);
  const d = await api.call('docs.setContent', { id: resume.id, roles: [{ roleId: first.id, bullets: [...keep, ...(extra ? [extra.id] : [])] }] });
  assert.equal(d.data.roles.length, 1);
  assert.equal(d.data.roles[0].roleId, first.id);
  assert.ok(!d.html.includes(second.company) || second.company === first.company);
  if (extra) assert.ok(d.data.roles[0].bullets.some((b) => b.text === extra.text));
  await assert.rejects(api.call('docs.setContent', { id: resume.id, roles: [] }), /at least one job/);
});
