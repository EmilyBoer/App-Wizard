const $ = (s) => document.querySelector(s);
const status = (text, good) => { const st = $('#status'); st.className = 's ' + (good ? 'ok' : 'bad'); st.innerHTML = '<span class="dot"></span>' + text; };
chrome.storage.local.get(['token', 'site']).then(({ token, site }) => { $('#token').value = token ? (site ? `${site}|${token}` : token) : ''; if (!token) $('#pair').open = true; });
chrome.runtime.sendMessage({ type: 'ping' }, (r) => {
  if (!r?.ok) return status('Can’t reach Margo. Check your pairing code below.');
  status(r.loggedIn ? `Connected to Margo${/127\.0\.0\.1/.test(r.site) ? ' on this computer' : ''}.` : 'Paste your pairing code below to connect.', r.loggedIn);
  if (!r.loggedIn) $('#pair').open = true;
});
// A code from the website looks like "https://site|code"; from the desktop app it's just the code.
$('#save').onclick = async () => {
  const raw = $('#token').value.trim();
  const [site, token] = raw.includes('|') ? raw.split('|') : ['', raw];
  if (site) {
    let origin; try { origin = new URL(site).origin; } catch { return status('That code doesn’t look right. Copy it again from Margo.'); }
    const ok = await chrome.permissions.request({ origins: [origin + '/*'] });
    if (!ok) return status('Margo needs permission to talk to ' + origin + '.');
    await chrome.storage.local.set({ site: origin, token });
  } else await chrome.storage.local.set({ site: '', token });
  $('#save').textContent = 'Saved';
  chrome.runtime.sendMessage({ type: 'ping' }, (r) => status(r?.loggedIn ? 'Connected to Margo.' : 'That code didn’t work. Copy a fresh one from Margo.', r?.loggedIn));
};
$('#fill').onclick = async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  await chrome.scripting.executeScript({ target: { tabId: tab.id, allFrames: true }, files: ['fill.js'] });
  window.close();
};
