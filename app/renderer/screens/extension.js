import { call, esc, on, toast } from '../lib.js';

// Browser extension (December 22: set up for real, on the website and the desktop app).
// It fills forms from Profile and Answers, attaches the resume and cover letter made for that job,
// and never presses submit.
export async function render(root) {
  const { code, hosted } = await call('ext.pairing');
  root.innerHTML = `<div class="page ext-page" style="max-width:920px">
<div class="head"><div><h1>Browser extension</h1><p class="muted">Apply without retyping anything. The Margo extension fills in application forms, attaches the resume and cover letter we made for that job, and stops before submit. You check everything and send it yourself.</p></div></div>

<section class="ext-group"><h2>What it does</h2><div class="ext-box">
  <div class="ext-row"><b>Fills the form</b><span class="small muted">Name, email, phone, address, links, current job, and the yes-or-no questions from <a href="#/answers">Application answers</a>.</span></div>
  <div class="ext-row"><b>Attaches your files</b><span class="small muted">The tailored resume and cover letter for that job, as PDFs, straight into the upload fields.</span></div>
  <div class="ext-row"><b>Asks before anything personal</b><span class="small muted">Gender, ethnicity, veteran and disability questions are only filled with answers you saved. Blank ones are left for you.</span></div>
  <div class="ext-row"><b>Never presses submit</b><span class="small muted">You see the finished form and send it. Then press “I submitted it” and the job moves to Applied.</span></div>
</div></section>

<section class="ext-group"><h2>Set it up</h2><p class="small muted">Works in Chrome, Edge, Arc and Brave. It’s in early testing, so for now you add it by hand; it takes about a minute.</p><div class="ext-box">
  <div class="ext-step"><span class="ext-n">1</span><div><b>Download the extension</b><p class="small muted">Unzip the file. You’ll get a folder called margo-extension.</p><a class="btn secondary small" href="${hosted ? '/margo-extension.zip' : 'http://127.0.0.1:47321/margo-extension.zip'}" download>Download margo-extension.zip</a></div></div>
  <div class="ext-step"><span class="ext-n">2</span><div><b>Add it to your browser</b><p class="small muted">Open <span class="mono">chrome://extensions</span> (or <span class="mono">edge://extensions</span>), turn on <b>Developer mode</b>, press <b>Load unpacked</b> and pick the margo-extension folder. Pin the Margo icon so it’s easy to find.</p></div></div>
  <div class="ext-step"><span class="ext-n">3</span><div><b>Connect it to your account</b><p class="small muted">Press the Margo icon, open <b>Pairing code</b>, paste this code and press Save. Keep it private: it lets the extension fill forms as you.</p>
    <div class="row"><input type="text" readonly value="${esc(code)}" id="tok" class="mono" style="flex:1 1 320px"><button class="btn" data-act="copy">Copy</button></div>
    <button class="btn link small" data-act="reset" style="align-self:flex-start">Make a new code</button></div></div>
  <div class="ext-step"><span class="ext-n">4</span><div><b>Fill an application</b><p class="small muted">Open a job’s application page, press the Margo icon, then <b>Fill this application</b>. Make the application in Margo first so your resume and cover letter are ready to attach. While it makes the PDFs, Chrome shows a short “started debugging” bar; that’s the extension printing them.</p></div></div>
</div></section>
</div>`;
  on(root, {
    copy: () => navigator.clipboard.writeText(root.querySelector('#tok').value).then(() => toast('Copied.')),
    reset: async () => { if (!confirm('Make a new code? The old one stops working, so you’ll paste the new one into the extension.')) return; const r = await call('ext.pairing', { reset: true }); root.querySelector('#tok').value = r.code; toast('New code ready. Paste it into the extension.'); },
  });
}
