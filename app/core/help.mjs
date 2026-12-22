// Help center articles. Short, plain, searchable. Also given to the chat so
// "Ask Margo" answers the same way, and published at /help on the hosted site
// (one page, FAQ markup) so people searching these questions can find us.
//
// Titles are written the way people search (December 22, Emily: "SEO optimize
// the questions"). Links: [words](#/route) opens that place in Margo. On the
// public page the same links point into /app/. Keep every answer true to
// shared/app-spec.md: no feature we don't have.

export const ARTICLES = [
  { id: 'start', title: 'How does Margo set up my AI job search?', tags: 'setup start begin first time getting started how long', body: `Setup takes about 25 minutes and saves as you go, so you can stop any time and pick up where you left off.

1. Your background: drop in your resumes and your LinkedIn. We turn them into one work history, your bullet vault, and ask you to settle anything that doesn't match.
2. Jobs you want: name a few companies and job titles. We find the postings for you.
3. Your answers: pay, where you want to work, relocation and when you can start.
4. Find your fit: rate a handful of real, live jobs so we learn what suits you.
5. Your writing voice: paste a few things you wrote and a cover letter or two, so everything we write sounds like you.
6. Your resume: we rebuild your own resume design (or you pick one of ours) and show it working on a real job.

After that, find your matches on [Your journey](#/journey).` },
  { id: 'tailor', title: 'How do I tailor my resume to a job description with AI?', tags: 'tailor tailored resume job description keywords ats match customize', body: `Open a job and press Draft application (or Create application on a saved job). We write a resume for that job from your bullet vault: we lead with what the job asks for, reorder and reword your real results, and write a fresh summary.

Every line comes from your own history, and every number is checked against it. See it all under Your application on the job's page, or in [Documents](#/documents).` },
  { id: 'cover-letter', title: 'Can AI write a cover letter that sounds like me?', tags: 'cover letter ai write my voice tone personal sound like me', body: `Yes. Every application gets a cover letter written from your real experience, in the voice we learned from your writing samples and the cover letters you shared in setup.

Not quite you? Add more samples in [Writing voice](#/profile/style). We also flag words you'd never use, and we never write buzzwords like "passionate" or "synergy".` },
  { id: 'edit-resume', title: 'How do I edit my resume in Margo?', tags: 'edit change resume bullet wording fix line', body: `On the job's page, under Your application, press Review on the resume and click any line to change it.

To change a fact (a date, a title, a result), change it in your [bullet vault](#/profile/vault). Every resume is built from it, so fixing it there fixes it everywhere. Use + Add a bullet under a job to add something new.` },
  { id: 'gaps', title: 'What if a job asks for experience I don’t have on my resume?', tags: 'gap missing skill requirement experience fill in have you done this', body: `On the job's page, What they want lists each thing the job asks for. Anything we can't find in your history shows Address this requirement.

Tell us if you've done it: type it, or tap the mic and just say it, and we write it up as one resume line from only what you said. Add it to your vault, or press Leave out to take it off the list. We never claim what you haven't done. We never invent experience.` },
  { id: 'truth', title: 'Will an AI resume writer make things up?', tags: 'truth lie invent accurate facts honest fabricate hallucinate', body: `Not Margo. Everything we write comes from your own history. We reword and reorder; we never invent jobs, dates, numbers, skills or results.

After Claude writes a draft, we check it in code: every resume line must come from a line in your [bullet vault](#/profile/vault), and every number must match. Anything that fails goes back to your own wording.` },
  { id: 'ats', title: 'Is my resume readable by applicant tracking systems (ATS)?', tags: 'ats applicant tracking system readable parse keywords robot', body: `Yes. After every PDF we make, we read its text back and check that the words and their order come out right, the way a hiring system reads it. Text never goes below 10 point, and designs keep real text rather than pictures of text.

Pick or tweak your look in [Resume design](#/profile/design).` },
  { id: 'design', title: 'Can I keep my own resume design, or use a template?', tags: 'design template look font color layout own canva keep', body: `Both. In setup we rebuild the design from your newest resume, with its fonts and colors, and fill it with your words. You can switch to one of our templates any time and change the layout, colors, fonts and spacing in [Resume design](#/profile/design).

Every resume we make for you uses the design you pick.` },
  { id: 'canva', title: 'How do I use my Canva resume design?', tags: 'canva design import template pdf', body: `In Canva, press Share, then Download, and pick PDF Standard. Add that PDF in [Documents](#/documents) as a resume.

We rebuild your layout so hiring systems can read it. Photos, skill bars and decorative graphics become plain text. Check the side-by-side in [Resume design](#/profile/design); if it isn't close enough, pick one of our templates.` },
  { id: 'custom-font', title: 'Can I use a custom font on my resume?', tags: 'font custom upload canva typeface ttf otf woff license', body: `Margo includes a set of free fonts that are safe to put in PDFs. If your design uses a different font, we swap in the closest one.

For your exact font: find the font file (.ttf, .otf, .woff or .woff2), make sure you're allowed to use it, then upload it in [Resume design](#/profile/design), Fonts. If the font file says it can't be placed in PDFs, we warn you.` },
  { id: 'length', title: 'How long should my resume be: one page or two?', tags: 'length page one page two pages font size cut', body: `One page by default. Up to 1½ pages if you have 10 or more years of experience, or if you turn it on in [Resume design](#/profile/design).

Text never gets smaller than 10 point. If it doesn't fit, we cut the least relevant lines from your oldest roles first, then roles older than your "how far back" setting, then shorten the summary.` },
  { id: 'editable-format', title: 'Can I download my resume as a Word or text file?', tags: 'word docx editable download format google docs text', body: `Every resume comes as a PDF and as plain text. The plain text pastes cleanly into Word, Google Docs or an application form. A Word download is being considered for later.

Find your files in [Documents](#/documents).` },
  { id: 'download', title: 'Where do I find my tailored resumes and cover letters?', tags: 'download pdf save file folder documents where', body: `In [Documents](#/documents), under Made by Margo: one row per job with its resume and cover letter. They're also on each job's page.

Files are named like Jordan_Lee_Resume_Company_Role.pdf, so you can tell them apart in an application form.` },
  { id: 'linkedin', title: 'How do I add my LinkedIn profile to Margo?', tags: 'linkedin profile pdf export data screenshots import', body: `LinkedIn doesn't let other apps read profiles, so add it one of these ways:

Save to PDF (fastest): on your LinkedIn profile, press the three dots (…) under your name, then Save to PDF.

Download your data (most complete): LinkedIn Settings, Data privacy, Get a copy of your data.

Add the file on your [Profile](#/profile), in the LinkedIn row. We compare it with your resumes and ask which is right when dates or titles differ. Nothing is added without your OK.` },
  { id: 'find-jobs', title: 'How does Margo find jobs that match me?', tags: 'find jobs match matching search recommend sites greenhouse lever ashby', body: `We read job lists straight from companies' own hiring systems (Greenhouse, Lever, Ashby, SmartRecruiters and Workable) and career pages that publish standard job data. These are always current, so you don't see expired jobs.

Every job you add or rate teaches us more companies to watch and what fits you. New matches land on [Your journey](#/journey).` },
  { id: 'alerts', title: 'Can I use LinkedIn or Indeed job alerts?', tags: 'linkedin indeed alerts email forward paste glassdoor ziprecruiter', body: `Yes. LinkedIn and Indeed don't share their job lists with other apps, but their alert emails include the jobs. Open an alert, copy it all and paste it into Add jobs on [Your journey](#/journey). We pull out every job link and check each one.

Coming later: your own Margo address to forward alerts to.` },
  { id: 'expired', title: 'Why don’t I see expired job postings?', tags: 'expired closed old stale ghost jobs', body: `Every job comes from the company's own live list. If a job disappears from that list, we mark it closed on [Your journey](#/journey), so you don't spend time on a job that's gone.` },
  { id: 'track', title: 'How do I track my job applications?', tags: 'track tracker applications status board table kanban follow up', body: `[Your journey](#/journey) tracks every job: Saved, Ready to apply, Applied, Interviewing and Negotiating. Status moves on its own as you go (Create application, I applied), and we remind you when it's time to follow up.

Applied somewhere outside Margo? Press Add a job I applied to. Prefer rows? Press Show as a table.` },
  { id: 'not-a-match', title: 'How do I tell Margo a job isn’t right for me?', tags: 'not a match not for me skip hide remove dislike', body: `Press Not a match (or Not for me) on the job. It leaves your board, and we learn from it, so you see fewer jobs like it.` },
  { id: 'learning', title: 'How does Margo learn what jobs I like?', tags: 'learn smart preferences rules feedback improve', body: `Every yes, no, save and edit teaches us. When a pattern is clear, it becomes a plain rule you can read, like "No jobs that need a car". See and change your rules on your [Profile](#/profile). Edits you make to resumes and letters are used as examples next time.` },
  { id: 'apply', title: 'Does Margo apply to jobs for me automatically?', tags: 'auto apply automatic submit apply for me bot', body: `No, and on purpose. We get each application ready (resume, cover letter and form answers), and you press send. Nothing goes out without your yes.

On the job's page, press Open and fill application to start.` },
  { id: 'extension', title: 'How do I autofill job applications with the browser extension?', tags: 'extension chrome edge autofill fill application form browser', body: `The Margo extension fills in application forms using your profile and the answers you approved. Today it works with the Margo desktop app; it's coming to the website next.

Set it up from [Extension](#/extension). Open an application, press the Margo button, check everything, answer anything marked "needs you", and press submit yourself. We never answer personal questions (salary, demographics, why you're leaving) unless you saved an answer.` },
  { id: 'cheat-sheet', title: 'How do I prepare for a job interview with AI?', tags: 'interview prep cheat sheet questions answers practice research', body: `Press Make interview cheat sheet on the job's page. We research the company and the people you're meeting, then give you likely questions with answers built from your real results, ideas to bring, questions to ask and a thank-you note.

Find your interviews and cheat sheets in [Interviews](#/interviews).` },
  { id: 'calendar', title: 'How do I add an interview?', tags: 'calendar interview invite ics schedule add', body: `In [Interviews](#/interviews), press Got an interview? Add it, and fill in the date and time. You can also drop in the calendar invite file (.ics). Google and Outlook calendar connections are coming later.` },
  { id: 'feedback', title: 'How do I report a problem or share an idea?', tags: 'feedback bug problem idea report contact support', body: `Press Feedback at the top of any page. Pick the spot on the page (we show you where it is) or keep it general, then tell us what happened. Typing or talking is fine. We read every one.` },
  { id: 'account', title: 'How do I change my email or password?', tags: 'account email password login log in sign in linkedin change', body: `Open [Account](#/account). There you can see the email you sign in with, change your password and log out. Changing your password logs you out on every other device.` },
  { id: 'forgot-password', title: 'I forgot my Margo password. How do I reset it?', tags: 'forgot password reset locked out cant log in', body: `On the log-in screen, press "Forgot your password?" and enter your email. We send a link that works once, for one hour. Open it and choose a new password.

No email? Check spam, and make sure it's the address you signed up with.` },
  { id: 'linkedin-signin', title: 'Can I sign in to Margo with LinkedIn?', tags: 'linkedin sign in login continue', body: `Where it's switched on, "Continue with LinkedIn" signs you in with your LinkedIn account. LinkedIn shares only your name, email and photo with us: not your work history and not your connections. To use your LinkedIn experience, add your profile PDF (see "How do I add my LinkedIn profile to Margo?").` },
  { id: 'privacy', title: 'Is my resume data private?', tags: 'privacy data secure stored private safe sold', body: `Yes. Your information belongs to your account and nobody else can see it. On the desktop app it stays on your computer. To write and match, Margo sends the needed parts of your profile and the job to Claude (by Anthropic). We never sell or share your data, and we never read your email.` },
];

/** [words](#/route) → words, for plain-text uses (search, the chat). */
export const plain = (s) => String(s).replace(/\[([^\]]+)\]\(#\/[^)]*\)/g, '$1');

export function searchHelp(query) {
  const q = String(query || '').toLowerCase().split(/\W+/).filter((w) => w.length > 1);
  if (!q.length) return ARTICLES.map(({ id, title, body }) => ({ id, title, body }));
  return ARTICLES.map((a) => {
    const hay = `${a.title} ${a.tags} ${plain(a.body)}`.toLowerCase();
    const score = q.reduce((s, w) => s + (a.title.toLowerCase().includes(w) ? 3 : 0) + (a.tags.includes(w) ? 2 : 0) + (hay.includes(w) ? 1 : 0), 0);
    return { id: a.id, title: a.title, body: a.body, score };
  }).filter((a) => a.score > 0).sort((a, b) => b.score - a.score);
}

const escHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** One answer as HTML: paragraphs, numbered steps and links. `base` is where #/routes live ('' in the app, '/app/' on the public page). */
export function answerHtml(body, base = '') {
  return String(body).split(/\n\n+/).map((para) => {
    const lines = para.split('\n');
    const link = (t) => escHtml(t).replace(/\[([^\]]+)\]\((#\/[^)]*)\)/g, (_, w, h) => `<a href="${base}${h}">${w}</a>`);
    if (lines.every((l) => /^\d+\.\s/.test(l))) return `<ol>${lines.map((l) => `<li>${link(l.replace(/^\d+\.\s/, ''))}</li>`).join('')}</ol>`;
    return `<p>${lines.map(link).join('<br>')}</p>`;
  }).join('');
}

/** The public help page: every question, with FAQ markup for search engines. */
export function helpPage({ origin = '' } = {}) {
  const faq = { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: ARTICLES.map((a) => ({ '@type': 'Question', name: a.title, acceptedAnswer: { '@type': 'Answer', text: plain(a.body) } })) };
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Margo help: AI job search, tailored resumes and cover letters in your voice</title>
<meta name="description" content="Answers about Margo, the truthful AI job search: tailoring your resume to a job description, cover letters that sound like you, ATS-readable designs, tracking applications and interview prep.">
${origin ? `<link rel="canonical" href="${escHtml(origin)}/help">` : ''}
<script type="application/ld+json">${JSON.stringify(faq).replace(/</g, '\\u003c')}</script>
<style>
body{margin:0;font:17px/1.6 system-ui,-apple-system,"Segoe UI",sans-serif;color:#261B2A;background:#F1EBF2}
main{max-width:780px;margin:0 auto;padding:48px 20px 80px}
a{color:#261B2A}
h1{font-size:40px;line-height:1.1;margin:0 0 8px}
.lede{color:#5c4d60;margin:0 0 28px}
nav ol{columns:2;column-gap:28px;padding-left:20px;margin:0 0 40px;font-size:15px}
nav li{margin:0 0 6px;break-inside:avoid}
section{background:#fff;border:1px solid #CBB8CC;border-radius:16px;padding:20px 24px;margin:0 0 14px}
h2{font-size:20px;line-height:1.3;margin:0 0 8px}
section p{margin:0 0 10px}section p:last-child{margin:0}
.top{font-size:14px}
@media (max-width:600px){h1{font-size:30px}nav ol{columns:1}}
</style></head><body><main>
<p class="top"><a href="/">margo</a> · <a href="/app/">Sign in</a></p>
<h1>Help</h1><p class="lede">Short answers about Margo, the AI job search that tells the truth and sounds like you.</p>
<nav aria-label="Questions"><ol>${ARTICLES.map((a) => `<li><a href="#${a.id}">${escHtml(a.title)}</a></li>`).join('')}</ol></nav>
${ARTICLES.map((a) => `<section id="${a.id}"><h2>${escHtml(a.title)}</h2>${answerHtml(a.body, '/app/')}</section>`).join('\n')}
</main></body></html>`;
}
