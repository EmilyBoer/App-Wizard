import test from 'node:test';
import assert from 'node:assert/strict';
import { voiceStats, statsInWords, voiceDrift, voiceBlock, voiceGuide } from '../core/ai.mjs';

const MINE = `I run the website for a small parks nonprofit. It's a lot of pages and not a lot of people. I've learned to keep things simple.

Last spring we moved 400 pages to a new system. We did it on schedule. Nobody lost a page, and the team finally liked publishing. That's the part I'm proudest of.

I'd love to do that work for you. I'm good at the unglamorous parts. I like making hard things easy for the people who use them.`;

test('voice stats measure rhythm and habits from real writing', () => {
  const st = voiceStats([MINE]);
  assert.ok(st.sentenceWords > 4 && st.sentenceWords < 14, `short sentences, got ${st.sentenceWords}`);
  assert.ok(st.contractions >= 8, 'uses contractions');
  assert.equal(st.exclamations, 0);
  assert.match(statsInWords({ ...st, words: 200 }), /contractions freely/);
});

test('drafts that drift from their voice get plain notes', () => {
  const st = { ...voiceStats([MINE]), words: 400 };
  const stiff = 'I am writing to express my considerable interest in the position, as I believe that my extensive background in digital content management, cross-functional collaboration and stakeholder alignment would enable me to contribute meaningfully to your organization. I am confident that I would be an excellent addition to your team; I would welcome the opportunity to discuss this further! '.repeat(2);
  const notes = voiceDrift(stiff, { stats: st });
  assert.ok(notes.some((n) => /longer than yours/.test(n)));
  assert.ok(notes.some((n) => /contractions/.test(n)));
  assert.ok(notes.some((n) => /exclamation/.test(n)));
  assert.deepEqual(voiceDrift(MINE.repeat(2), { stats: st }), []);
});

test('the voice block carries rules, numbers, their passages and their edits', () => {
  const b = voiceBlock({ guide: ['Opens with the reader, not with I.'], stats: { ...voiceStats([MINE]), words: 300 }, exemplars: [{ text: "I've learned to keep things simple.", kind: 'writing' }], recentEdits: [{ before: 'Leveraged synergies', after: 'Worked with the team' }], never: ['ninja'] }, { kind: 'writing' });
  for (const want of ['Opens with the reader', 'contractions', "I've learned to keep things simple.", 'Worked with the team', 'ninja', 'passionate']) assert.ok(b.includes(want), want);
});

test('passages must be their real words: invented ones are dropped', async () => {
  const claude = { json: async () => ({ guide: ['Short sentences.'], exemplars: [{ text: "I've learned to keep things simple." }, { text: 'I am a visionary leader who drives synergy.' }], signature: ['unglamorous parts', 'world-class'], sampleLine: 'x' }) };
  const out = await voiceGuide(claude, { samples: [{ text: MINE, kind: 'writing' }], dials: {}, never: [], profile: { roles: [] } });
  assert.deepEqual(out.exemplars.map((e) => e.text), ["I've learned to keep things simple."]);
  assert.deepEqual(out.signature, ['unglamorous parts']);
});
