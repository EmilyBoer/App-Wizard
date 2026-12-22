// Every job Claude does inside Margo. Each one:
//  - gets only the facts it needs,
//  - must answer in a fixed JSON shape,
//  - is checked afterwards in code (see verify* functions) before anything is saved or shown.

import { fileBlock } from './claude.mjs';

const TRUTH = `Truth rules (never break these):
- Use only facts found in the person's own materials or approved profile. Never invent employers, titles, dates, numbers, skills, tools, degrees or results.
- Rewording, reordering and choosing what to emphasize is fine. Stretching the truth is not.
- If something would help but isn't in the materials, ask about it instead of writing it.
- Job postings the person wants are NOT their experience. Personality test results are NOT experience.`;

// Buzzwords we never write for anyone, on top of each person's own leave-out list.
const BUZZWORDS = ['passionate', 'synergy', 'rockstar', 'results-driven', 'leverage', 'dynamic'];
const neverList = (voice) => [...new Set([...BUZZWORDS, ...(voice?.never || [])].map((w) => String(w).toLowerCase()))];

const STYLE = `Writing style: plain, warm, specific. Short sentences. No buzzwords ("passionate", "synergy", "leverage", "rockstar", "results-driven", "dynamic"). No em dashes.`;

// ---------- Materials ----------

/** A file named or summed up as their resume is their resume, whatever else is attached. */
export function looksLikeResume(name = '', summary = '') {
  return /\b(resume|résumé|cv)\b/i.test(String(name)) || /\byour\b[^.]*\b(resume|résumé|cv)\b/i.test(String(summary));
}

export async function readMaterial(claude, file) {
  const system = `You sort files someone uploaded to set up their job search. Be quick: look, decide, summarize.
${TRUTH}
Decide what the file is:
- "resume": a resume or CV (any age)
- "linkedin": a LinkedIn profile PDF, LinkedIn data export, or screenshots of LinkedIn
- "review": a performance review, feedback, award or recommendation
- "portfolio": work samples, case studies, project write-ups
- "writing": something they wrote (cover letter, email, post) that shows how they write
- "personality": a personality or strengths test (CliftonStrengths, Myers-Briggs, DISC, Enneagram...)
- "job_posting": ONLY a job description on its own, for a role they might want (NOT their experience)
- "other"
If the file has their resume in it, it is "resume", even when a cover letter or a job posting is attached to it.
Only for "job_posting" or "writing", also copy out the full text faithfully in "text". For every other kind, leave "text" empty: the file itself is read later.
Shape: {"kind": string, "summary": "one short sentence for the person, e.g. 'Your 2024 resume, 3 roles'", "text": "", "jobPosting": {"title": string, "company": string} | null}`;
  // Text we already have only needs its start to be sorted.
  const block = file.text != null && !file.base64 ? { type: 'text', text: `File: ${file.name}\n\n${String(file.text).slice(0, 4000)}` } : fileBlock(file);
  let out = await claude.json({ system, content: [block, { type: 'text', text: `File name: ${file.name}` }], maxTokens: 300, fast: true });
  const kinds = ['resume', 'linkedin', 'review', 'portfolio', 'writing', 'personality', 'job_posting', 'other'];
  if (!kinds.includes(out.kind)) out.kind = 'other';
  if (out.kind === 'job_posting' && looksLikeResume(file.name, out.summary)) out.kind = 'resume'; // a resume with a letter or posting attached is still a resume (Emily, December 22)
  if ((out.kind === 'job_posting' || out.kind === 'writing') && file.text == null) {
    // Need the words for these two: copy them out (only these).
    const full = await claude.json({ system: `Copy out all the text of this file faithfully, keeping line breaks.\nShape: {"text": string}`, content: [fileBlock(file)], maxTokens: 6000, fast: true });
    out.text = full.text || '';
  }
  out.text = String(file.text ?? out.text ?? '');
  return out;
}

// ---------- Profile ----------

export async function buildProfile(claude, materials, current) {
  const usable = materials.filter((m) => ['resume', 'linkedin', 'review', 'portfolio', 'other'].includes(m.kind) && (m.text || m.raw));
  const system = `You combine someone's resumes, LinkedIn and other files into one accurate work history.
${TRUTH}
Rules:
- Each source is labeled with an id like [m_ab12]. Every role, bullet and skill lists the ids it came from in "sources".
- Merge the same role found in several files into one. Keep the clearest wording of each bullet; merge near-duplicates.
- When files use different titles for the same job, keep the newest resume's title as "title" and list every other title from the files in "altTitles". Titles are never a conflict.
- When files disagree about another fact (start/end date, company name), add a "conflict" with each version and its source. Use the resume's version in the role for now.
- Keep EVERY result from EVERY file in the role's bullets: resumes old and new, LinkedIn, reviews, case studies, portfolios. This is their bullet vault, and different jobs will use different lines. Only merge true near-duplicates (same result, same facts). Leave "underselling" empty.
- Keep EVERY other section the person uses, under their own heading, as its own section: e.g. "AI work", "Passion projects", "Projects", "Volunteer", "Awards", "Publications", "Speaking", and grouped skills like "Technical skills: HTML, CSS, JavaScript". Never fold these into a job or into the plain skills list. kind is "tags" for a list of short skills or tools, "items" for things with a name and a line about them.
- Dates as "YYYY-MM" or "YYYY"; end "present" if current.
Shape: {
 "contact": {"name","email","phone","location","linkedin","website"},
 "summary": "2 sentences from their own materials, or empty",
 "roles": [{"company","title","altTitles":[],"start","end","location","sources":[],"bullets":[{"text","sources":[]}]}],
 "education": [{"school","degree","field","year","sources":[]}],
 "certifications": [{"name","year","sources":[]}],
 "skills": [{"name","sources":[]}],
 "sections": [{"title":"their heading, as written","kind":"tags|items","items":[{"name","detail","year","link","sources":[]}]}],
 "conflicts": [{"label":"e.g. Start date at Meridian Parks Foundation","company","field":"start|end|title|company","options":[{"value","source"}]}],
 "underselling": [{"text","company","source"}]
}`;
  // Each file goes in as itself: PDFs and screenshots as documents, the rest as text.
  const content = usable.flatMap((m) => [
    { type: 'text', text: `----- [${m.id}] ${m.name} (${m.kind}) -----` },
    m.raw ? fileBlock({ name: m.name, mime: m.mime, base64: m.raw }) : { type: 'text', text: m.text },
  ]);
  if (current?.roles?.length) content.push({ type: 'text', text: `The person already approved this profile; keep their approved wording and choices unless a new file adds to it:\n${JSON.stringify(slimProfile(current))}` });
  return claude.json({ system, content, maxTokens: 12000, temperature: 0 });
}

export function slimProfile(p) {
  return {
    contact: p.contact, summary: p.summary,
    roles: (p.roles || []).map((r) => { const ok = [r.title, ...(r.altTitles || [])].filter((t) => !(r.titlesOff || []).includes(t)); return ({ id: r.id, company: r.company, title: ok[0] || r.title, ...(ok.length > 1 ? { altTitles: ok.slice(1) } : {}), start: r.start, end: r.end, location: r.location, bullets: (r.bullets || []).map((b) => ({ id: b.id, text: b.text })) }); }),
    education: p.education, certifications: p.certifications, skills: (p.skills || []).map((s) => s.name), sections: (p.sections || []).map((x) => ({ title: x.title, kind: x.kind, items: x.items.map((i) => ({ name: i.name, detail: i.detail, year: i.year })) })),
  };
}

// ---------- Voice ----------

// ---------- Bullet vault: room to strengthen ----------

/** Pick the bullets that would be stronger with a fact only the person knows, and ask one question for each. */
export async function strengthenQuestions(claude, { roles }) {
  const system = `You are a sharp, kind resume coach helping someone strengthen the result lines in their bullet vault.
${TRUTH}
Read every line. Pick up to 10 that would be clearly stronger with ONE fact only the person knows, best opportunities first. Look for:
- scale: no count, size or volume ("published pages" → how many, how often)
- speed: says faster, quicker or more efficient without how much ("sped up reviews" → by about how much, or from what to what)
- outcome: an action with no result ("built a checklist" → what changed once people used it)
- scope: no budget, team size, audience, number of sites, brands or markets
- specifics: a vague verb or object ("optimized workflows", "improved processes" → which work, what exactly)
- role: unclear whether they led, owned or helped
Write one short question per line, in plain words, as "you", that names their actual thing (not "this task"). Make it easy to answer from memory: invite a rough number ("about how many", "roughly what percent", "from what to what") or a few words. Never suggest, guess or hint at a number. Skip lines that are already specific and measurable.
If answering takes more than one fact (for example how many pages AND how often, or from what time to what time), add "fields": 2 or 3 short labels, one per fact, like ["Pages published", "How often"] or ["Before", "After"]. Otherwise leave "fields" out.
Shape: {"items":[{"bulletId":string,"question":string,"why":"scale"|"speed"|"outcome"|"scope"|"specifics"|"role","fields"?:[string]}]}`;
  const content = roles.map((r) => `${r.title} at ${r.company}\n${r.bullets.map((b) => `[${b.id}] ${b.text}`).join('\n')}`).join('\n\n');
  const out = await claude.json({ system, content, maxTokens: 2500 });
  const ids = new Set(roles.flatMap((r) => r.bullets.map((b) => b.id)));
  const WHY = ['scale', 'speed', 'outcome', 'scope', 'specifics', 'role'];
  return (out.items || []).filter((x) => x && ids.has(x.bulletId) && x.question).slice(0, 10)
    .map((x) => ({ bulletId: x.bulletId, question: String(x.question).slice(0, 200), why: WHY.includes(x.why) ? x.why : 'specifics', fields: Array.isArray(x.fields) ? x.fields.map((f) => String(f).slice(0, 40)).filter(Boolean).slice(0, 3) : [] }));
}

const numbersIn = (t) => (String(t).match(/\d[\d,.]*/g) || []).map((n) => n.replace(/[,.]+$/, '').replace(/,/g, ''));

/** Rewrite one line using only the line and the person's answer. Any number not in either is refused. */
export async function rewriteBullet(claude, { text, question, answer }) {
  const system = `Rewrite one resume result line using ONLY facts in the line and in the person's answer.
${TRUTH}
${STYLE}
One line, starting with a strong verb. Add the new fact from the answer. Do not add any number, tool, title or claim that isn't in the line or the answer. If the answer adds nothing usable, return the line unchanged.
Shape: {"text": string}`;
  const out = await claude.json({ system, content: `Line: ${text}\nWe asked: ${question}\nTheir answer: ${answer}`, maxTokens: 300, fast: true });
  const next = String(out.text || '').trim();
  const allowed = new Set([...numbersIn(text), ...numbersIn(answer)]);
  if (!next || numbersIn(next).some((n) => !allowed.has(n))) return { text, changed: false };
  return { text: next, changed: next !== text };
}

// ---------- Voice (Emily, December 22: "make the voice learner really, really smart") ----------
// Four layers, each checkable: (1) numbers measured in code from their own writing, (2) a written
// guide with concrete rules, (3) short passages copied word for word from what they wrote (checked
// in code, so nothing is invented), and (4) what they changed in our drafts. Every writer gets the
// same voice block, and drafts are measured against the numbers afterwards.

const CONTRACTION = /\b\w+'(s|re|ve|ll|d|m|t)\b|\b(can't|won't|don't|isn't|aren't|didn't|doesn't|wasn't|weren't|couldn't|wouldn't|shouldn't|i'm|i've|i'll|i'd|we're|we've|it's|that's|there's|let's)\b/gi;
const sentencesOf = (t) => String(t).replace(/\s+/g, ' ').split(/(?<=[.!?])\s+(?=[A-Z"“(])/).map((x) => x.trim()).filter((x) => x.split(/\s+/).length >= 3);
const wordsOf = (t) => String(t).toLowerCase().match(/[a-z][a-z'’-]*/g) || [];

/** Measure how someone writes, in plain numbers, from their own text. */
export function voiceStats(texts = []) {
  const all = texts.map((t) => String(t || '').replace(/[’]/g, "'")).filter((t) => t.trim().length > 40);
  if (!all.length) return null;
  const sents = all.flatMap(sentencesOf);
  const words = all.flatMap(wordsOf);
  const n = Math.max(words.length, 1);
  const per1k = (re) => Math.round((all.join(' ').match(re) || []).length * 1000 / n * 10) / 10;
  const lens = sents.map((x) => x.split(/\s+/).length).sort((x, y) => x - y);
  const paras = all.flatMap((t) => t.split(/\n\s*\n/)).map((p) => sentencesOf(p).length).filter(Boolean);
  const openers = {};
  for (const sx of sents) { const k = wordsOf(sx).slice(0, 2).join(' '); if (k) openers[k] = (openers[k] || 0) + 1; }
  return {
    words: words.length,
    sentenceWords: lens.length ? Math.round(lens.reduce((x, y) => x + y, 0) / lens.length) : 0,
    shortShare: lens.length ? Math.round(lens.filter((l) => l <= 10).length / lens.length * 100) : 0,
    longShare: lens.length ? Math.round(lens.filter((l) => l >= 28).length / lens.length * 100) : 0,
    paragraphSentences: paras.length ? Math.round(paras.reduce((x, y) => x + y, 0) / paras.length * 10) / 10 : 0,
    contractions: per1k(CONTRACTION),
    iPer1k: per1k(/\bI\b/g),
    wePer1k: per1k(/\bwe\b/gi),
    youPer1k: per1k(/\byou\b/gi),
    exclamations: per1k(/!/g),
    questions: per1k(/\?/g),
    semicolons: per1k(/;/g),
    parentheses: per1k(/\(/g),
    openers: Object.entries(openers).filter(([, c]) => c >= 2).sort((x, y) => y[1] - x[1]).slice(0, 6).map(([k]) => k),
  };
}

/** The stats as plain instructions a writer can follow. */
export function statsInWords(st) {
  if (!st || st.words < 80) return '';
  const out = [`Their sentences average about ${st.sentenceWords} words (${st.shortShare}% are 10 words or fewer, ${st.longShare}% are 28 or more).`];
  if (st.paragraphSentences) out.push(`Their paragraphs run about ${st.paragraphSentences} sentences.`);
  out.push(st.contractions >= 8 ? 'They use contractions freely (I\'m, it\'s, we\'ve).' : st.contractions <= 2 ? 'They almost never use contractions.' : 'They use contractions now and then.');
  if (st.exclamations === 0) out.push('They never use exclamation points.'); else if (st.exclamations > 3) out.push('They use the odd exclamation point.');
  if (st.semicolons === 0) out.push('No semicolons.');
  if (st.questions > 3) out.push('They sometimes ask a question to make a point.');
  if (st.wePer1k > st.iPer1k) out.push('They often say "we" for team work.');
  return out.join(' ');
}

/** Everything a writer needs to sound like them, in one block. Used by every writing prompt. */
export function voiceBlock(voice = {}, { kind = 'letter' } = {}) {
  const v = voice || {};
  const ex = (v.exemplars || []).filter((e) => !kind || !e.kind || e.kind === kind || kind !== 'letter' || e.kind === 'writing').slice(0, 6);
  const edits = (v.recentEdits || []).slice(-8);
  return [
    (v.guide || []).length ? `How they write:\n- ${v.guide.join('\n- ')}` : '',
    statsInWords(kind === 'letter' && v.letterStats ? v.letterStats : v.stats),
    v.openers ? `How they open: ${v.openers}` : '',
    v.storyShape ? `How they tell a result: ${v.storyShape}` : '',
    (v.signature || []).length ? `Phrases that are theirs (use one only if it fits naturally): ${v.signature.join(' | ')}` : '',
    (v.avoid || []).length ? `Habits they avoid: ${v.avoid.join('; ')}` : '',
    ex.length ? `Passages they really wrote. Match the rhythm, warmth and word choice; never copy their facts or sentences into this draft:\n${ex.map((e) => `"${e.text}"`).join('\n')}` : '',
    (v.approvedLines || []).length ? `Lines they approved as sounding like them: ${v.approvedLines.slice(-5).join(' | ')}` : '',
    edits.length ? `What they changed in our drafts (before → after). Learn the pattern:\n${edits.map((e) => `- "${e.before}" → "${e.after}"`).join('\n')}` : '',
    `Never use: ${neverList(v).join(', ')}`,
  ].filter(Boolean).join('\n');
}

/** Compare a draft with how they write; plain notes when it drifts. */
export function voiceDrift(text, voice = {}) {
  const st = voice?.letterStats || voice?.stats; const d = voiceStats([text]);
  if (!st || st.words < 150 || !d) return [];
  const notes = [];
  if (d.sentenceWords > st.sentenceWords * 1.35 + 2) notes.push(`Sentences run longer than yours (about ${d.sentenceWords} words; you average ${st.sentenceWords}).`);
  if (d.sentenceWords < st.sentenceWords * 0.65 - 2) notes.push(`Sentences are choppier than yours (about ${d.sentenceWords} words; you average ${st.sentenceWords}).`);
  if (st.contractions >= 8 && d.contractions < 2) notes.push('No contractions, and you use them a lot.');
  if (st.contractions <= 2 && d.contractions >= 8) notes.push('Lots of contractions, and you rarely use them.');
  if (st.exclamations === 0 && d.exclamations > 0) notes.push('Has an exclamation point, and you never use them.');
  if (st.semicolons === 0 && d.semicolons > 0) notes.push('Has a semicolon, and you never use them.');
  return notes;
}

export async function voiceGuide(claude, { samples, dials, never, profile, edits = [] }) {
  const letters = samples.filter((x) => /letter/i.test(x.kind || ''));
  const other = samples.filter((x) => !/letter/i.test(x.kind || ''));
  const system = `You are an editor who studies how one person writes, so letters and answers written for them sound like them on a good day, not like AI.
${TRUTH}
Study their writing closely: sentence length and rhythm, how they open, how they tell a result (what first: the problem, the action or the number?), how warm or reserved they are, how they talk about other people, favorite words and turns of phrase, punctuation habits, what they never do. Cover letters show how they pitch themselves; other writing shows their natural voice. Where the two differ, say so in a rule.
Dials are 0 to 4: formal(0)↔relaxed(4), reserved(0)↔warm(4), serious(0)↔playful(4), short(0)↔detailed(4), modest(0)↔confident(4), plain(0)↔colorful(4). A missing dial means the middle. Dials the person set override what you see. With no writing samples, the dials are all you have: follow them closely and keep it natural. Playful never means jokes in a cover letter; at most a light, human touch.
Their edits to our drafts are the strongest signal: they show exactly what sounded wrong.
Rules must be concrete and checkable ("Opens with the reader's problem, not with 'I'"), never vague ("Writes clearly").
Exemplars: copy 3 to 6 short passages (1 to 3 sentences each) WORD FOR WORD from their writing that best show their voice. Do not change a single character. Prefer passages without private details.
Write ONE sample sentence, first person, about a real result from their profile, in their voice.
Shape: {"guide": ["8 to 12 concrete rules"], "openers": "one sentence: how they open a letter or message", "storyShape": "one sentence: how they tell a result", "signature": ["up to 5 short phrases they really use"], "avoid": ["up to 6 habits or words they never use"], "exemplars": [{"text": string, "kind": "letter|writing"}], "sampleLine": string, "sampleFrom": "bullet id used"}`;
  const block = (list, label) => list.length ? `${label}:\n${list.map((x) => `--- ${x.name || ''}\n${String(x.text).slice(0, 6000)}`).join('\n')}` : `${label}: none`;
  const content = `Dials: ${JSON.stringify(dials)}
Words they never use: ${never.join(', ') || 'none'}
${block(letters, 'Cover letters they wrote')}
${block(other, 'Other writing (their natural voice)')}
Measured from their writing: ${statsInWords(voiceStats(samples.map((x) => x.text))) || 'not enough writing to measure'}
Edits they made to our drafts (before → after):
${edits.slice(-20).map((e) => `- "${e.before}" → "${e.after}"`).join('\n') || 'none yet'}
Profile bullets:
${(profile.roles || []).flatMap((r) => (r.bullets || []).map((b) => `[${b.id}] ${r.company}: ${b.text}`)).join('\n')}`;
  const out = await claude.json({ system, content, maxTokens: 2500 });
  // Exemplars must be their real words: keep only passages found verbatim (spacing aside) in a sample.
  const flat = (t) => String(t).replace(/[’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ').trim().toLowerCase();
  const pool = samples.map((x) => flat(x.text));
  out.exemplars = (out.exemplars || []).map((e) => (typeof e === 'string' ? { text: e } : e)).filter((e) => e?.text && e.text.length >= 25 && pool.some((p) => p.includes(flat(e.text)))).slice(0, 6);
  out.signature = (out.signature || []).filter((ph) => pool.some((p) => p.includes(flat(ph)))).slice(0, 5);
  return out;
}

// ---------- What you want ----------

export async function understandWants(claude, { examples, profile, titles }) {
  const system = `You help someone describe the jobs they should go after, from three kinds of real postings:
- "interviewed": jobs that recently got them an interview. Strongest signal: employers already said yes to this match.
- "fit": jobs they feel suit their background.
- "reach": a stretch they'd love. It shows direction, not the center of the search.
These postings are what they WANT or were considered for, never their experience.
Find what the interviewed and fit postings have in common: the day-to-day work, kind of employer, level, pay, location.
Say in one plain sentence what the reach adds (more senior? new field?).
Suggest up to 5 other job titles that describe the same work AND fit their real experience.
Pick 10 to 20 keywords that signal the right job.
Shape: {"summary": "one or two sentences: 'Your sweet spot: ...'", "reach": "one sentence or empty", "titles": ["the titles of the interviewed and fit postings, cleaned up"], "suggestedTitles": [string], "keywords": [string], "level": "mid|senior|lead|manager|unclear", "payRange": "e.g. $85k to $105k or empty", "employerTypes": ["Nonprofit|Public media|Health|Education|Government|Tech company|Agency|Finance that appear in interviewed or fit postings"]}`;
  const content = `Titles they already picked: ${titles.join(', ') || 'none'}
Their roles: ${(profile.roles || []).map((r) => `${r.title} at ${r.company}`).join('; ')}
Postings:
${examples.map((e, i) => `#${i + 1} [${e.kind || 'fit'}] ${e.title || ''} ${e.company || ''}\n${String(e.text || '').slice(0, 5000)}`).join('\n\n')}`;
  return claude.json({ system, content, maxTokens: 2000 });
}

// ---------- Matching ----------

export async function explainMatch(claude, { profile, want, job, rules }) {
  const system = `You judge whether a job fits a person, using only their real profile and what they told us they want. Be honest; a weak match is useful information.
${TRUTH}
Steps:
1. List the job's must-haves (max 7) and, for each, the profile bullet id that best shows it, or null. fit = "direct" (clearly done it), "related" (similar, transferable) or "gap".
2. qualified: true if most must-haves are direct or related.
3. direction: is the day-to-day work what they want? "core", "adjacent" or "off".
4. mission: does the employer type match what they love/avoid? "love", "fine", "avoid" or "neutral".
5. practical: pay, location, job type against their must-haves. ok true/false and a short note.
6. verdict: "strong", "good", "stretch" or "skip". why: 1 or 2 plain sentences for the person.
7. gapQuestions: up to 2 questions to ask them about gaps that they might actually have done (never assume they have).
Shape: {"mustHaves":[{"want","bulletId","fit"}], "qualified":{"ok":bool,"note"}, "direction":{"label","note"}, "mission":{"label","note"}, "practical":{"ok":bool,"note"}, "verdict", "why", "gapQuestions":[string]}`;
  const content = `What they want: ${JSON.stringify(slimWant(want))}
Learned preferences: ${(rules || []).map((r) => r.text).join(' | ') || 'none yet'}
Profile: ${JSON.stringify(slimProfile(profile))}
Job: ${job.title} at ${job.company} (${job.location || 'location not listed'})
${String(job.description || '').slice(0, 9000)}`;
  const out = await claude.json({ system, content, maxTokens: 2500, temperature: 0.1 });
  const ids = new Set(allBullets(profile).map((b) => b.id));
  out.mustHaves = (out.mustHaves || []).map((m) => ({ ...m, bulletId: ids.has(m.bulletId) ? m.bulletId : null, fit: m.bulletId && ids.has(m.bulletId) ? m.fit : 'gap' }));
  return out;
}

export function slimWant(w) {
  return { titles: w.titles, work: w.work, places: w.places, payFloor: w.payFloor, where: w.where, level: w.level, jobType: w.jobType, dealBreakers: w.dealBreakers, summary: w.summary, ambiguous: w.ambiguous };
}

export function allBullets(profile) {
  return (profile.roles || []).flatMap((r) => (r.bullets || []).map((b) => ({ ...b, roleId: r.id, company: r.company })));
}

// ---------- Resume ----------

export async function tailorResume(claude, { profile, want, voice, job, match, edits = [], limits }) {
  const system = `You tailor a resume for one job. You may only choose, reorder and reword the person's existing bullets.
${TRUTH}
${STYLE}
Rules:
- Every bullet you write names the profile bullet it came from ("from"). Keep every number, name and tool exactly as in the source. Do not add numbers.
- Company names and dates are copied exactly. For each role, "title" is the role's title or one of its altTitles, copied exactly: pick the one closest to this job. Never write any other title.
- Lead each role with the bullets that matter most for this job. Use the job's words only where the source bullet supports them.
- Include roles from the last ${limits.yearsBack} years. Current role: 3 to 6 bullets. Older roles: 1 to 4.
- Summary: 2 sentences, built only from the profile.
- Skills: up to 12, only from the profile's skills, most relevant first.
- Follow the person's past edits (they show what they like).
Shape: {"summary": string, "roles": [{"roleId": string, "title": string, "bullets": [{"from": "bullet id", "text": string, "relevance": 1-5}]}], "skills": [string], "keywordsUsed": [string]}`;
  const content = `Job: ${job.title} at ${job.company}
${String(job.description || '').slice(0, 8000)}
Match notes: ${JSON.stringify(match || {})}
Voice (for the summary and any rewording):
${voiceBlock({ ...voice, recentEdits: edits }, { kind: 'writing' })}
Profile: ${JSON.stringify(slimProfile(profile))}`;
  const draft = await claude.json({ system, content, maxTokens: 5000, temperature: 0.2 });
  return verifyResume(draft, profile, voice);
}

const NUM = /\$?\d[\d,.]*\s*(?:%|k|m|x|\+)?/gi;
const nums = (s) => (String(s).match(NUM) || []).map((n) => n.replace(/[\s,]/g, '').toLowerCase());

/** Code check after Claude: drop anything not traceable to the profile. */
export function verifyResume(draft, profile, voice = {}) {
  const byId = new Map(allBullets(profile).map((b) => [b.id, b]));
  const roles = new Map((profile.roles || []).map((r) => [r.id, r]));
  const notes = [];
  const never = neverList(voice);
  const outRoles = [];
  for (const r of draft.roles || []) {
    const role = roles.get(r.roleId);
    if (!role) { notes.push(`Dropped a role we couldn't find in your profile.`); continue; }
    const bullets = [];
    for (const b of r.bullets || []) {
      const src = byId.get(b.from);
      if (!src) { notes.push(`Dropped a line with no source: "${trim(b.text)}"`); continue; }
      // Never the same result twice in one job (an original and its saved rewording).
      const root = src.variantOf || src.id;
      if (bullets.some((x) => x.root === root)) continue;
      let text = String(b.text || '').trim();
      const srcNums = new Set(nums(src.text));
      const extra = nums(text).filter((n) => !srcNums.has(n));
      if (extra.length) { notes.push(`Used your original wording because a number didn't match: "${trim(src.text)}"`); text = src.text; }
      const bad = never.find((w) => text.toLowerCase().includes(w));
      if (bad) { notes.push(`Used your original wording to avoid "${bad}".`); text = src.text; }
      text = text.replace(/\s*[—–]\s*/g, ', ');
      bullets.push({ from: b.from, root, text, relevance: Number(b.relevance) || 3 });
    }
    const okTitles = [role.title, ...(role.altTitles || [])].filter((t) => !(role.titlesOff || []).includes(t));
    const title = okTitles.find((t) => t && t === String(r.title || '').trim()) || okTitles[0] || role.title;
    outRoles.push({ roleId: role.id, company: role.company, title, start: role.start, end: role.end, location: role.location, bullets });
  }
  // keep the person's role order (most recent first)
  const order = (profile.roles || []).map((r) => r.id);
  outRoles.sort((a, b) => order.indexOf(a.roleId) - order.indexOf(b.roleId));
  const skillNames = new Set((profile.skills || []).map((s) => s.name.toLowerCase()));
  const skills = (draft.skills || []).filter((s) => skillNames.has(String(s).toLowerCase()));
  if ((draft.skills || []).length !== skills.length) notes.push('Left out skills that aren’t in your profile.');
  const summaryNums = nums(draft.summary).filter((n) => !allBullets(profile).some((b) => nums(b.text).includes(n)));
  const summary = summaryNums.length ? (profile.summary || '') : String(draft.summary || '').replace(/\s*[—–]\s*/g, ', ');
  return { contact: profile.contact, summary, roles: outRoles, skills, education: profile.education || [], certifications: profile.certifications || [], sections: profile.sections || [], keywordsUsed: draft.keywordsUsed || [], checks: notes };
}

const trim = (s) => (String(s).length > 70 ? String(s).slice(0, 67) + '…' : String(s));

// ---------- Cover letter ----------

export async function writeLetter(claude, { profile, voice, job, match, want }) {
  const system = `You write a cover letter in the person's own voice for one job.
${TRUTH}
${STYLE}
Rules:
- 220 to 320 words, 3 or 4 paragraphs. Open with something specific about this role or company from the posting, not "I am writing to apply".
- Use 2 or 3 real results from the profile; for each, name the bullet id you used in "factsUsed".
- Every number must appear in a bullet you list in factsUsed.
- Follow the voice guide. Never use the words they never use.
- Close plainly. No "I look forward to hearing from you at your earliest convenience".
Shape: {"greeting": "Dear Hiring Team,", "paragraphs": [string], "closing": "Thank you,", "factsUsed": [string]}`;
  const content = `Job: ${job.title} at ${job.company}
${String(job.description || '').slice(0, 7000)}
Why it fits: ${match?.why || ''}
Their voice:
${voiceBlock(voice, { kind: 'letter' })}
What they want: ${want?.summary || ''}
Profile: ${JSON.stringify(slimProfile(profile))}`;
  let draft = await claude.json({ system, content, maxTokens: 2500, temperature: 0.5 });
  // Sound check: if the draft drifts from how they write, one pass to bring it back. Facts stay exactly as they are.
  const drift = voiceDrift((draft.paragraphs || []).join('\n\n'), voice);
  if (drift.length) {
    try {
      const fixed = await claude.json({ system: `You edit one cover letter so it sounds like its writer. Change rhythm and wording only. Keep every fact, number, name and the facts used exactly as they are. ${STYLE}\nShape: {"paragraphs": [string]}`, content: `What's off: ${drift.join(' ')}\nTheir voice:\n${voiceBlock(voice, { kind: 'letter' })}\nLetter:\n${(draft.paragraphs || []).join('\n\n')}`, maxTokens: 2000, temperature: 0.3 });
      if ((fixed.paragraphs || []).length) draft = { ...draft, paragraphs: fixed.paragraphs };
    } catch {}
  }
  const out = verifyLetter(draft, profile, voice);
  out.voiceNotes = voiceDrift(out.paragraphs.join('\n\n'), voice);
  return out;
}

export function verifyLetter(draft, profile, voice = {}) {
  const bullets = allBullets(profile);
  const used = (draft.factsUsed || []).map((id) => bullets.find((b) => b.id === id)).filter(Boolean);
  const allowed = new Set([...used, ...bullets].flatMap((b) => nums(b.text)));
  const checks = [];
  const never = neverList(voice);
  const paragraphs = (draft.paragraphs || []).map((p) => String(p).replace(/\s*[—–]\s*/g, ', '));
  for (const p of paragraphs) {
    for (const n of nums(p)) if (!allowed.has(n) && !/^20\d\d$/.test(n)) checks.push(`Check this number: "${n}" isn't in your profile.`);
    for (const w of never) if (p.toLowerCase().includes(w)) checks.push(`Uses "${w}", which you never say.`);
  }
  const words = paragraphs.join(' ').split(/\s+/).filter(Boolean).length;
  return { greeting: draft.greeting || 'Dear Hiring Team,', paragraphs, closing: draft.closing || 'Thank you,', name: profile.contact?.name || '', factsUsed: used.map((b) => b.id), words, checks, ok: checks.length === 0 };
}

// ---------- Interview cheat sheet ----------

// ---------- Interview cheat sheet ----------
// Built like a great prep page a friend would make the night before: researched, in the person's
// voice, with an at-a-glance line for every answer so they can glance at it during the call.
// Four steps: research (web search), then the brief, the questions and the homework, written in parallel.

const CHEAT_RULES = `${TRUTH}
Everything about the person comes only from their profile, their saved answers and what they sent this employer. Every answer and story lists the profile bullet ids it uses in "from".
Facts about the company, the interviewer and the website come only from the research notes or the job posting. If something isn't there, leave it out. Never guess a person's background.
Write answers in the first person, in the person's own voice: plain words, short sentences, warm. No buzzwords.
"glance" lists are what they glance at during a live call: 3 to 8 very short fragments each, like "Old Navy: built Mexico + Japan sites" or "Ask what he wants first". Arrows (→) and + are fine there.
Be honest about gaps: say what they haven't done, then what carries over.`;

/** Look for a job posting that may have expired: the original, an archived or reposted copy, or the closest current one at that company. */
// Dream job ideas from their own history: a step up, a related move, a pivot their skills support. Titles only, never claims. (2026-12-19)
export async function dreamIdeas(claude, { profile, examples }) {
  const system = `Suggest 4 aspirational next jobs for this person: a realistic step up in seniority, a related move, and a pivot that their real skills support. Base it only on their work history and the jobs they said fit. Use common, searchable job titles. For each, one short plain sentence on why it fits them, naming real work from their history. No hype words.
Shape: {"ideas":[{"title":string,"why":string}]}`;
  const out = await claude.json({ system, content: `Work history:\n${JSON.stringify(slimProfile(profile)).slice(0, 9000)}\n\nJobs they said fit:\n${(examples || []).map((x) => `${x.title}${x.company ? ` at ${x.company}` : ''}`).join('\n')}`, maxTokens: 600 });
  return (out.ideas || []).filter((x) => x && x.title).slice(0, 4).map((x) => ({ title: String(x.title).slice(0, 80), why: String(x.why || '').slice(0, 200) }));
}

export async function findPosting(claude, { company, title, open = false }) {
  const system = `${open ? 'Someone wants to apply to a job and gave us the company and the job title. Search the web for the current, open posting: the company\'s own careers page or its hiring system (Greenhouse, Lever, Ashby, Workday and the like) first, then job boards. If that exact job is closed, the closest current opening at the same company with a very similar title.' : 'Someone interviewed for a job and the posting is gone. Search the web for it: the original posting, a copy on a job board or archive, a repost, or the closest current opening at the same company with the same or a very similar title.'}
Only list postings you actually found and opened. Never invent a posting, a link or a duty. If you find nothing, return an empty list.
End your reply with JSON only, in this shape:
{"found":[{"title":string,"company":string,"url":string,"when":string (posted date or "unknown"),"match":"same job"|"similar job at this company","description":string (the duties and requirements as written in the posting, up to 1,500 characters)}]}
At most 3, best first.`;
  const r = await claude.research({ system, content: `Company: ${company}\nJob title: ${title}`, maxUses: 6, maxTokens: 4000 });
  let found = [];
  try { const t = r.text; const j = t.slice(t.lastIndexOf('{"found"')); found = (JSON.parse(j.slice(0, j.lastIndexOf('}') + 1)).found || []); } catch { found = []; }
  const real = new Set(r.sources.map((s) => s.url));
  return found.filter((f) => f && f.url && /^https?:\/\//.test(f.url) && (real.has(f.url) || r.sources.some((s) => s.url.split('?')[0] === f.url.split('?')[0]))).slice(0, 3)
    .map((f) => ({ title: String(f.title || title).slice(0, 120), company: String(f.company || company).slice(0, 120), url: f.url, when: String(f.when || 'unknown').slice(0, 40), match: f.match === 'same job' ? 'same job' : 'similar job at this company', description: String(f.description || '').slice(0, 2000) }));
}

export async function cheatResearch(claude, { job, interview, companySite }) {
  const system = `You research a company and a job interview so someone can prepare. Search the web. Keep only facts you found, each with its date when there is one.
About people: only their public professional background (current role, past employers and roles, public talks or articles). Nothing personal.
Write plain notes in these sections: COMPANY (what it does, products, size, customers), NEWS (last 6 months, dated, newest first), INTERVIEWER (one block per person), WEBSITE (observations about the pages most related to this role: what's strong, what's missing, specifics like page titles or calls to action), TERMS (terms from the posting a newcomer should understand, each in one plain sentence). Say "not found" where you found nothing.`;
  const content = `Company: ${job.company}${companySite ? ` (${companySite})` : ''}
Role: ${job.title}
Interviewing with: ${interview.with || 'unknown'}${interview.about ? `\nWhat the person already knows about them: ${interview.about}` : ''}
Job posting:
${String(job.description || '').slice(0, 5000)}`;
  return claude.research({ system, content, maxUses: 10, maxTokens: 6000 });
}

const cheatContext = ({ profile, job, interview, research, voice, answers, sent, earlier, want }) => `Interview: ${JSON.stringify(interview)}
Earlier rounds for this job (what they learned): ${earlier.length ? earlier.map((e) => `${e.date} ${e.round || ''} with ${e.with || '?'}: ${e.notes || 'no notes'}`).join(' | ') : 'none'}
Job: ${job.title} at ${job.company}${job.pay ? ` · ${job.pay}` : ''}${job.location ? ` · ${job.location}` : ''}
${String(job.description || '').slice(0, 6000)}
Research notes:
${String(research || 'none').slice(0, 12000)}
What they sent this employer:
${sent || 'nothing on file'}
Their voice:
${voiceBlock(voice || {}, { kind: 'writing' })}
Their saved answers: ${answers.filter((a) => a.answer).map((a) => `${a.question}: ${a.answer}`).join(' | ') || 'none'}
Their pay floor: ${want?.payFloor || 'not set'}
Profile: ${JSON.stringify(slimProfile(profile))}`;

export async function cheatBrief(claude, ctx) {
  const system = `You write the top of an interview cheat sheet.
${CHEAT_RULES}
Shape: {
 "subtitle": "one line: who, their role, and where this round sits among earlier rounds",
 "interviewer": {"name": string, "short": "how to refer to them in headings: a first name, or a role like 'the hiring manager'", "glance": [..], "details": ["2 to 4 bullets of background from research, each starting with a bold-worthy short label then a colon"], "caresAbout": ["what they will likely care about, from their role"], "meansForYou": "2 to 3 sentences: what this means for how to show up, naming the person's most relevant experience"},
 "news": {"title": "the most relevant recent item", "glance": [..], "details": ["3 to 5 bullets"], "other": "one sentence on other recent news", "howToUse": "one natural line they could say"} or null,
 "land": [{"title": "a first-person claim", "proof": "the real facts that prove it"}] (exactly 3, chosen for this interviewer),
 "onPaper": [{"source": "Resume" or "Cover letter", "says": "an exact quote from what they sent that could invite a follow-up or sounds stronger than the profile supports", "youSay": "how to say it out loud, accurately"}] (0 to 4; quotes must be word for word),
 "notOnPaper": [{"topic": "something the role asks for that isn't on what they sent", "youSay": "an honest answer"}] (2 to 5),
 "logistics": {"glance": [..], "salary": "the posted range vs their saved answer or floor, what's realistic", "salaryScript": "what to say", "location": "what to know", "locationScript": "what to say, or empty", "authorization": "from saved answers, or empty", "notes": ["things to know before answering: who sets pay, levers besides base"], "yourCall": "the decision only they can make before the call"},
 "ask": {"glance": [..], "list": ["5 to 7 questions for this specific person, using what was learned in earlier rounds"], "tip": "how many to pick given the length"},
 "after": ["what to do after the call"],
 "thankYou": "a short thank-you note, 60 to 90 words, with [one thing they said] as a placeholder"
}`;
  return claude.json({ system, content: cheatContext(ctx), maxTokens: 7000, temperature: 0.3 });
}

export async function cheatQuestions(claude, ctx) {
  const system = `You write the questions part of an interview cheat sheet: what this specific interviewer is likely to ask, with answers ready to say.
${CHEAT_RULES}
Group the questions by topic. Pick the topics from this interviewer's role and the job (for example "Working with marketing", "How you'd run the site", "The product"). Always start with "Opening" (tell me about yourself, why this company and role) and end with "Gaps" (the honest hard ones, including "tell me about something that went wrong").
Shape: {"groups": [{"title": string, "questions": [{
  "q": "the question as they'd ask it",
  "glance": [..],
  "answer": ["1 to 4 short first-person paragraphs, the way they'd say it"],
  "tips": [{"label": "e.g. For [name] specifically, If they want more, Why it lands, Tone, Short version, Plain English", "text": string}],
  "flag": {"label": "e.g. The facts, Don't mention", "text": string} or null,
  "yourStory": true if this is one of their signature stories,
  "steps": ["3 to 5 short step labels if a simple process diagram would help, otherwise empty"],
  "from": ["bullet ids"]
}]}]}
Write 5 to 7 groups and 20 to 28 questions in all. Use real numbers from the profile. Each answer should take 30 to 90 seconds to say.`;
  return claude.json({ system, content: cheatContext(ctx), maxTokens: 16000, temperature: 0.3 });
}

export async function cheatHomework(claude, ctx) {
  const system = `You write the "homework" part of an interview cheat sheet: ideas the person could bring about this company, and plain-English explainers.
${CHEAT_RULES}
Ideas must come from the research notes (website observations, news) and the posting. Every idea is specific: name the page, product or detail. If the research has nothing specific, return fewer ideas, even none.
Shape: {
 "title": "Ideas for [company] (short)",
 "top3": [{"title": "one-line idea", "detail": "2 to 3 sentences, specific"}],
 "quickWins": [{"title": string, "detail": string}] (0 to 8),
 "bigPlays": [{"title": string, "detail": string}] (0 to 6),
 "lookedAt": "what was researched and when, and a reminder to check it themselves",
 "framing": "one line on how to bring ideas up without sounding critical",
 "edge": "one or two sentences on why their background makes them good at this, or empty",
 "primers": [{"term": string, "plain": "2 to 4 plain sentences", "ifAsked": "an honest line to say about their experience with it, or empty"}] (3 to 8, for terms in the posting a newcomer needs)
}`;
  return claude.json({ system, content: cheatContext(ctx), maxTokens: 8000, temperature: 0.3 });
}

/** The whole sheet. Research failures never stop it; the sheet says what it couldn't check. */
export async function cheatSheet(claude, ctx, { onStep = () => {} } = {}) {
  let research = ctx.research || '', sources = [], researchNote = '';
  if (claude.research) {
    onStep(`Researching ${ctx.job.company}${ctx.interview.with ? ` and ${ctx.interview.with}` : ''}…`);
    try { const r = await cheatResearch(claude, { job: ctx.job, interview: ctx.interview, companySite: ctx.companySite }); research = `${r.text}\n\n${research}`; sources = r.sources; }
    catch (e) { researchNote = `We couldn't search the web this time (${e.message}), so this uses the posting and the company's own pages only.`; }
  }
  onStep('Writing your cheat sheet…');
  const c = { ...ctx, research };
  const [brief, qs, homework] = await Promise.all([cheatBrief(claude, c), cheatQuestions(claude, c), cheatHomework(claude, c).catch(() => null)]);
  const ids = new Set(allBullets(ctx.profile).map((b) => b.id));
  const keep = (list) => (list || []).filter((id) => ids.has(id));
  const groups = (qs.groups || []).map((g) => ({ ...g, questions: (g.questions || []).map((q) => ({ ...q, from: keep(q.from) })) }));
  // A quote of what they sent must really be in what they sent.
  const sentText = String(ctx.sent || '').replace(/\s+/g, ' ');
  if (brief.onPaper) brief.onPaper = brief.onPaper.filter((o) => o.says && sentText.includes(String(o.says).replace(/\s+/g, ' ').replace(/^["“]|["”]$/g, '')));
  return { v: 2, ...brief, groups, homework, sources, researchNote };
}

export async function chat(claude, { messages, profile, want, job, rules, help = [] }) {
  const system = `You are the Margo helper: kind, calm, practical, a little playful. You help with a job search.
${TRUTH}
You can see the person's profile and what they want. When they tell you something new about their experience, offer to add it: put it in "proposals" as {"type":"add_bullet","company": string,"text": string} written in their words. Never add it yourself.
When they tell you a preference about jobs ("no more agency jobs", "I'd move to Denver"), add {"type":"rule","text": "plain rule"} to proposals.
Ask at most one question at a time. Keep replies short.
Shape: {"reply": string, "proposals": [ ... ]}`;
  const context = `Profile: ${JSON.stringify(slimProfile(profile))}
Wants: ${JSON.stringify(slimWant(want))}
Learned: ${(rules || []).map((r) => r.text).join(' | ')}
Help articles that may answer app questions (use these for how-to questions; mention the article title):
${help.filter(Boolean).map((a) => `## ${a.title}\n${a.body}`).join('\n\n') || 'none'}
${job ? `Looking at job: ${job.title} at ${job.company}\n${String(job.description || '').slice(0, 4000)}` : ''}`;
  const convo = [{ role: 'user', content: `[Context for you, not from the person]\n${context}` }, { role: 'assistant', content: '{"reply":"Got it.","proposals":[]}' },
    ...messages.slice(-16).map((m) => ({ role: m.role, content: m.text }))];
  return claude.json({ system, content: convo, maxTokens: 1500, temperature: 0.5 });
}

// ---------- Learning ----------

export async function summarizeLearning(claude, { events, rules, want }) {
  const system = `You look at how someone reacted to jobs and drafts and write short, plain preference rules.
Only write a rule if at least two events support it. Each rule says what changes: "We'll hide...", "We'll rank ... higher", "We'll write ... ".
Shape: {"rules": [{"text": string, "kind": "hide|boost|writing", "pattern": "a word or short phrase to look for, lowercase, or empty", "evidence": number}]}`;
  const content = `What they want: ${JSON.stringify(slimWant(want))}
Current rules: ${rules.map((r) => r.text).join(' | ') || 'none'}
Events: ${JSON.stringify(events.slice(-80))}`;
  return claude.json({ system, content, maxTokens: 1500, fast: true });
}

// ---------- Application form answers ----------

export async function draftAnswer(claude, { question, profile, voice, job, answers }) {
  const system = `You draft an answer to one job application question, in the person's voice.
${TRUTH}
${STYLE}
If the question is about salary, why they're leaving, relocation, visa, disability, veteran status, demographics, or anything personal and they have no saved answer, do NOT answer: return {"needsYou": true, "why": "..."}.
Shape: {"needsYou": false, "answer": string, "from": ["bullet id"]} or {"needsYou": true, "why": string}`;
  const content = `Question: ${question}
Saved answers they approved: ${answers.map((a) => `Q: ${a.question} A: ${a.answer}`).join('\n') || 'none'}
Job: ${job ? `${job.title} at ${job.company}` : 'unknown'}
Their voice:
${voiceBlock(voice, { kind: 'writing' })}
Profile: ${JSON.stringify(slimProfile(profile))}`;
  return claude.json({ system, content, maxTokens: 1000 });
}

// ---------- Canva design import ----------

export async function readDesign(claude, file) {
  const system = `You look at a resume design (a PDF exported from Canva) and describe its layout so it can be rebuilt as a clean, readable resume.
Shape: {"columns": 1 or 2, "sidebar": "left|right|none", "fonts": ["font names you can identify, heading first"], "accent": "#hex main accent color or #14213D", "sections": ["section names in reading order"], "decorations": ["photos, skill bars, icons, graphics you see"], "looksLike": "classic|modern|compact"}`;
  return claude.json({ system, content: [fileBlock(file), { type: 'text', text: 'Describe this resume design.' }], maxTokens: 800, temperature: 0 });
}

// ---------- Job details from a pasted posting ----------

export async function jobDetails(claude, { text, url }) {
  const system = `Pull the basic facts out of a job posting someone pasted. Only what the posting says; leave anything missing empty.
Shape: {"title": string, "company": string, "location": string, "remote": "remote|hybrid|onsite|", "pay": "as written, e.g. $95,000 to $115,000, or empty", "level": "intern|junior|mid|senior|lead|manager|director|executive|"}`;
  const out = await claude.json({ system, content: `${url ? `Link: ${url}\n` : ''}${String(text || '').slice(0, 8000)}`, maxTokens: 300, fast: true });
  return { title: String(out.title || '').slice(0, 120), company: String(out.company || '').slice(0, 120), location: String(out.location || ''), remote: out.remote || '', pay: out.pay || '', level: out.level || '' };
}

// ---------- Jobs from a screenshot of a job alert ----------

export async function jobsFromImage(claude, file) {
  const system = `Someone took a screenshot of a job alert or a list of jobs (LinkedIn, Indeed, Google, Glassdoor, a job board email...). List every job you can see.
Only what is visible in the image. Leave anything you can't read empty. Never guess a company or a link.
Shape: {"source": "LinkedIn|Indeed|Google|Glassdoor|ZipRecruiter|Other", "jobs": [{"title": string, "company": string, "location": string, "pay": string, "posted": "as shown, e.g. 2 days ago", "url": "only if a full link is visible"}]}`;
  const out = await claude.json({ system, content: [fileBlock(file), { type: 'text', text: 'List the jobs in this screenshot.' }], maxTokens: 2500, fast: true });
  return { source: out.source || 'Other', jobs: (out.jobs || []).filter((j) => j.title).slice(0, 40) };
}

// ---------- Keep your own design: rebuild a resume's look in HTML and CSS ----------

const REBUILD_RULES = (fonts) => `Your rebuild is a template: the person's content gets poured into it for every tailored resume, so it must work for any number of jobs and bullets.

Blanks you can use (nothing else): {{name}} {{headline}} {{location}} {{phone}} {{email}} {{linkedin}} {{website}} {{summary}} {{skillsText}}
Lists: {{#roles}} … {{/roles}} with {{title}} {{company}} {{location}} {{dates}} {{start}} {{end}} and inside it {{#bullets}}{{text}}{{/bullets}}
{{#skills}}{{name}}{{/skills}}   {{#education}}{{degree}} {{field}} {{school}} {{year}}{{/education}}   {{#certifications}}{{name}} {{year}}{{/certifications}}
Other sections the person has (Projects, AI work, Volunteer, grouped skills…), styled like their other sections, placed where the original puts them (usually after experience): {{#sections}}<h2>{{title}}</h2>{{#items}}{{name}} {{detail}} {{year}}{{/items}}{{/sections}}
Show only if present: wrap with {{#phone}}…{{/phone}} (works for any blank). Separators between list items: {{^_last}}, {{/_last}}. Wrap every section in {{#summary}}, {{#skills}} etc. so empty sections disappear. The heading sits once, outside the repeat: {{#skills}}<h2>SKILLS</h2>{{#skills}}<li>{{name}}</li>{{/skills}}{{/skills}}. Use only the blank names listed here, spelled exactly.
Section headings are fixed text, written exactly as in the original (same words, same capitals).

Match the original as exactly as you can: page margins, every font size in pt, weights, italics, letter-spacing, capitals, colors (hex), line height, space between sections, jobs and bullets, rules and lines (thickness, color, length), columns and their widths, alignment, where dates sit, bullet characters and their indent, contact line layout and separators.

Technical rules:
- The template goes inside <div class="page">, which already has the page margins as padding. Give the margins in inches. Don't style .page itself.
- Write CSS against your own class names. Sizes in pt, widths in in, pt or %. Content is real text in reading order, name and contact first. Two columns: CSS grid. No tables for layout, no images, no scripts, no outside links.
- Shapes that run to the edge of the paper (a colored sidebar for the whole page height, a band across the top) go in BACKGROUND as divs with inline styles positioned in inches (position:absolute inside a full-page box that repeats on every page). Content never goes in BACKGROUND.
- Fonts: use exactly these family names, each with a generic fallback (serif or sans-serif): ${fonts.join(', ') || 'whatever the original uses'}.
- Small contact icons are fine as tiny inline SVGs if the original has them. Leave out photos, logos, skill bars, charts and other graphics; list them in leftOut.
- Avoid break-inside on large blocks; put break-inside:avoid on each job.

Answer in exactly these tagged parts:
<info>{"margin":{"top":in,"right":in,"bottom":in,"left":in},"fontRoles":{"heading":"family","body":"family"},"leftOut":["…"],"note":"one plain sentence on how close the rebuild is","differences":["only when comparing: what you fixed"]}</info>
<css>…</css>
<template>…</template>
<background>…(may be empty)</background>
<letterhead>the name and contact part of the template, styled the same, for cover letters</letterhead>`;

// Text colors read from the PDF itself: facts, not guesses from the picture (2026-12-19).
const COLOR_FACTS = (colors) => (colors?.length ? `\n\nText colors measured from the original file (exact; trust these over what the picture looks like): ${colors.map((c, i) => `${c.hex} (${Math.round(c.share * 100)}% of the text${i === 0 ? ', the body text' : ''})`).join(', ')}. Use these exact hex values: body text in ${colors[0].hex}; headings, the name, dates and links in whichever of the others they use. Don't darken gray text to black.` : '');

function readTagged(text) {
  const part = (k) => { const m = String(text).match(new RegExp(`<${k}>([\\s\\S]*?)</${k}>`, 'i')); return m ? m[1].trim() : ''; };
  let info = {};
  try { info = parseJsonLoose(part('info')); } catch { info = {}; }
  const out = { ...info, css: part('css'), template: part('template'), background: part('background'), letterHead: part('letterhead'), sample: null };
  const sample = part('sample');
  if (sample) { try { out.sample = parseJsonLoose(sample); } catch { /* optional */ } }
  return out;
}
function parseJsonLoose(s) { const t = String(s).trim(); const i = t.search(/[[{]/); return JSON.parse(t.slice(i)); }

/** First rebuild from the original file (PDF or image), or from a Word file's XML. */
export async function rebuildDesign(claude, { file, docx, fonts, colors }) {
  const system = `You rebuild a resume's visual design as HTML and CSS, as exactly as possible, so new content can be poured into it.\n\n${REBUILD_RULES(fonts)}${COLOR_FACTS(colors)}
<sample>{"contact":{"name","location","phone","email","linkedin","website"},"headline":"","summary":"","roles":[{"title","company","location","start","end","bullets":[{"text"}]}],"skills":[""],"education":[{"degree","field","school","year"}],"certifications":[{"name","year"}]}</sample>
In <sample>, copy the original resume's own words exactly (dates as written), every job and every bullet, leaving nothing out, so we can show your rebuild next to the original with the same text.`;
  const content = docx
    ? [{ type: 'text', text: `This is a Word resume. You can't see it, so read the layout from its XML. Sizes: w:sz is half-points (22 = 11pt). Spacing: w:spacing before/after in twentieths of a point; w:line 240 = single. Indents and margins (w:pgMar) are in twips: 1440 per inch. Colors are hex. Tables and tabs show columns and right-aligned dates.\n\nstyles.xml:\n${docx.styles}\n\ndocument.xml:\n${docx.document}` }]
    : [fileBlock(file), { type: 'text', text: 'Rebuild this resume design.' }];
  return readTagged(await claude.send({ system, content, maxTokens: 16000 }));
}

/** Compare a picture of the rebuild with the original and fix what's different. */
export async function compareDesign(claude, { file, docx, fonts, colors, current, snapshot, notes }) {
  const system = `You rebuilt a resume's design as HTML and CSS. Now compare your rebuild with the original and fix every visible difference: sizes, spacing, weights, colors, lines, alignment, columns, line breaks in the header. Be precise; small differences matter to the person.\n\n${REBUILD_RULES(fonts)}${COLOR_FACTS(colors)}\nIn <info>, list what you fixed in "differences".`;
  const content = [
    ...(docx ? [{ type: 'text', text: `The original is a Word file (XML below).\n\nstyles.xml:\n${docx.styles.slice(0, 15000)}\n\ndocument.xml:\n${docx.document.slice(0, 40000)}` }] : [{ type: 'text', text: 'The original:' }, fileBlock(file)]),
    ...(snapshot ? [{ type: 'text', text: 'Your rebuild, rendered with the same text:' }, { type: 'image', source: { type: 'base64', media_type: 'image/png', data: snapshot } }] : []),
    { type: 'text', text: `Your current rebuild:\n<info>${JSON.stringify({ margin: current.margin, fontRoles: current.fontRoles })}</info>\n<css>${current.css}</css>\n<template>${current.template}</template>\n<background>${current.background || ''}</background>\n<letterhead>${current.letterHead || ''}</letterhead>${notes ? `\n\nThe person says: "${notes}". Fix that first.` : ''}` },
  ];
  return readTagged(await claude.send({ system, content, maxTokens: 16000 }));
}

// ---------- A summary from their own history, in their voice ----------
export async function writeSummary(claude, { profile, voice }) {
  const system = `Write the 2 to 3 sentence summary at the top of this person's resume, in their voice.
Use only facts from their work history below: their real titles, kinds of work, employers' fields and results. Never add a skill, number, title or claim that isn't there. No buzzwords ("results-driven", "passionate", "dynamic"), no "I am a". Plain, specific, confident.
${voice ? voiceBlock(voice, { kind: 'writing' }) : ''}
Shape: {"summary": string}`;
  const out = await claude.json({ system, content: `Work history:\n${JSON.stringify(slimProfile(profile)).slice(0, 12000)}`, maxTokens: 400 });
  let text = String(out.summary || '').trim().replace(/\s*[—–]\s*/g, ', ');
  // Any number must already be in their bullets.
  const known = new Set(allBullets(profile).flatMap((b) => nums(b.text)));
  if (nums(text).some((n) => !known.has(n))) text = text.split(/(?<=[.!?])\s+/).filter((sent) => nums(sent).every((n) => known.has(n))).join(' ');
  return text;
}
