// Holds a resume or letter page while Chrome prints it to PDF (see background.js).
chrome.runtime.onMessage.addListener((msg, _s, reply) => {
  if (msg.type !== 'render') return;
  const doc = new DOMParser().parseFromString(msg.html, 'text/html');
  doc.querySelectorAll('script').forEach((s) => s.remove());
  document.documentElement.replaceWith(document.importNode(doc.documentElement, true));
  const done = () => reply(true);
  (document.fonts?.ready || Promise.resolve()).then(() => setTimeout(done, 300));
  return true;
});
