// Talks to Margo: the website (with a pairing code that names the site) or the desktop app on this computer.
const DESKTOP = 'http://127.0.0.1:47321';
const base = async () => (await chrome.storage.local.get('site')).site || DESKTOP;

async function callApp(path, body) {
  const { token } = await chrome.storage.local.get('token');
  const res = await fetch((await base()) + path, { method: 'POST', headers: { 'content-type': 'application/json', 'x-app-wizard-token': token || '' }, body: JSON.stringify(body || {}) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Margo didn’t answer. Check your pairing code in the Margo button.');
  return data;
}

// Turn a resume or letter page into a PDF, exactly as Margo lays it out: open it in a background tab,
// print it with Chrome's own PDF engine, close the tab. (Chrome shows a short "started debugging" bar while it prints.)
async function htmlToPdf(html) {
  const tab = await chrome.tabs.create({ url: chrome.runtime.getURL('render.html'), active: false });
  try {
    await new Promise((resolve) => { const on = (id, info) => { if (id === tab.id && info.status === 'complete') { chrome.tabs.onUpdated.removeListener(on); resolve(); } }; chrome.tabs.onUpdated.addListener(on); });
    await chrome.tabs.sendMessage(tab.id, { type: 'render', html });
    await chrome.debugger.attach({ tabId: tab.id }, '1.3');
    const out = await chrome.debugger.sendCommand({ tabId: tab.id }, 'Page.printToPDF', { printBackground: true, preferCSSPageSize: true, marginTop: 0, marginBottom: 0, marginLeft: 0, marginRight: 0 });
    await chrome.debugger.detach({ tabId: tab.id }).catch(() => {});
    return out.data;
  } finally { chrome.tabs.remove(tab.id).catch(() => {}); }
}

chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
  (async () => {
    try {
      if (msg.type === 'ping') { const { token } = await chrome.storage.local.get('token'); const r = await fetch((await base()) + '/ext/ping', { headers: { 'x-app-wizard-token': token || '' } }).then((x) => x.json()); reply({ ok: true, site: await base(), ...r }); return; }
      if (msg.type === 'fill') {
        const data = await callApp('/ext/fill', { url: msg.url });
        for (const k of ['resume', 'letter']) if (data[k] && !data[k].pdfBase64 && data[k].html) { try { data[k].pdfBase64 = await htmlToPdf(data[k].html); } catch (e) { data[k].pdfError = e.message; } }
        reply({ ok: true, data });
      } else if (msg.type === 'answer') reply({ ok: true, data: await callApp('/ext/answer', { question: msg.question, url: msg.url }) });
      else if (msg.type === 'submitted') reply({ ok: true, data: await callApp('/ext/submitted', { trackerId: msg.trackerId }) });
      else reply({ ok: false, error: 'Unknown' });
    } catch (e) { reply({ ok: false, error: e.message }); }
  })();
  return true;
});
