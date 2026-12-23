import test from 'node:test';
import assert from 'node:assert/strict';
import { newApi } from './helpers.mjs';

test('a job already on Your journey is never a new match, even as another copy of the same posting', async () => {
  const { api } = newApi();
  await api.call('auth.create', { name: 'Jordan Lee', email: 'jordan@example.com', password: 'longenough' });
  const s = api.store();
  const job = { id: 'gh:1pw:2', title: 'Senior Manager, Technical Talent Acquisition', company: '1password', url: 'https://jobs.example.com/1pw/2', description: 'A job.', score: 70 };
  s.update('jobs', (x) => { x.list.push(job, { ...job, id: 'gh:other:9', title: 'Something else', url: 'https://jobs.example.com/x/9' }); });
  // The journey entry points at an older copy of the same posting.
  s.update('tracker', (x) => { x.list.push({ id: 't_1', jobId: 'gh:1pw:OLD', title: job.title, company: job.company, url: job.url, status: 'ready', history: [], followUps: [] }); });
  const { jobs } = await api.call('jobs.list');
  assert.equal(jobs.find((j) => j.id === job.id).inJourney, true);
  assert.equal(jobs.find((j) => j.id === 'gh:other:9').inJourney, false);
  assert.equal((await api.call('app.overview')).newJobs, 1);
});
