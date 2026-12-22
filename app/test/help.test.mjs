import test from 'node:test';
import assert from 'node:assert/strict';
import { ARTICLES, helpPage, answerHtml, plain, searchHelp } from '../core/help.mjs';

const ROUTES = ['#/journey', '#/documents', '#/interviews', '#/extension', '#/account', '#/profile', '#/profile/vault', '#/profile/design', '#/profile/style'];

test('every help link opens a real place in Margo', () => {
  for (const a of ARTICLES) for (const [, href] of a.body.matchAll(/\]\((#\/[^)]*)\)/g)) assert.ok(ROUTES.includes(href), `${a.id}: ${href}`);
  assert.ok(ARTICLES.filter((a) => /\]\(#\//.test(a.body)).length >= 20, 'most answers link somewhere');
});

test('the public help page has every question and FAQ markup', () => {
  const html = helpPage({ origin: 'https://example.com' });
  assert.match(html, /"@type":"FAQPage"/);
  for (const a of ARTICLES) assert.ok(html.includes(`id="${a.id}"`));
  assert.match(html, /href="\/app\/#\/journey"/);
  assert.match(html, /rel="canonical" href="https:\/\/example.com\/help"/);
});

test('answers render safely and read plainly', () => {
  assert.equal(answerHtml('<b>hi</b> [Docs](#/documents)'), '<p>&lt;b&gt;hi&lt;/b&gt; <a href="#/documents">Docs</a></p>');
  assert.equal(plain('See [Docs](#/documents).'), 'See Docs.');
  assert.equal(searchHelp('cover letter')[0].id, 'cover-letter');
});
