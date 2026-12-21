import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mergeProfile } from '../core/profile.mjs';
import { resumeHtml, normalizeDesign } from '../core/docs.mjs';

// Emily, December 20: sections like "AI work" or "Passion projects" stay their own sections.
test('the person\'s own sections are kept, merged by heading, and shown on the resume', () => {
  const draft = { contact: { name: 'Jo' }, roles: [], skills: [], sections: [
    { title: 'AI work', kind: 'items', items: [{ name: 'Built a CMS assistant', detail: 'Drafts pages from briefs', year: '2025' }] },
    { title: 'Technical skills', kind: 'tags', items: [{ name: 'HTML' }, { name: 'CSS' }] },
  ] };
  const p1 = mergeProfile({}, draft);
  assert.equal(p1.sections.length, 2);
  const p2 = mergeProfile(p1, { ...draft, sections: [{ title: 'AI Work', kind: 'items', items: [{ name: 'Built a CMS assistant' }, { name: 'Prompt library' }] }] });
  assert.equal(p2.sections.length, 2, 'same heading merges');
  assert.equal(p2.sections[0].items.length, 2, 'new item added, duplicate skipped');
  const html = resumeHtml({ contact: { name: 'Jo' }, roles: [], skills: [], sections: p2.sections }, normalizeDesign({}));
  assert.match(html, /AI work/);
  assert.match(html, /Prompt library/);
  assert.match(html, /Technical skills/);
});
