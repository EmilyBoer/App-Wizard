// Small Claude API client. Uses the Messages API directly (no SDK needed).
// Every task asks for JSON back and is checked before use.

export class ClaudeError extends Error { constructor(m) { super(m); this.name = 'ClaudeError'; } }

export function makeClaude({ apiKey, model = 'claude-sonnet-5-5', fastModel = 'claude-haiku-5-5', fetchImpl = fetch } = {}) {
  async function send({ system, content, fast = false, maxTokens = 4000 }) {
    if (!apiKey) throw new ClaudeError('Margo can’t write right now because it isn’t connected to Claude. (For Emily: add the key to app/config/claude.json and restart.)');
    if (!/^sk-ant-/.test(apiKey.trim())) throw new ClaudeError('That doesn’t look like a Claude API key. Keys start with sk-ant-. Copy it again from console.anthropic.com.');
    let res;
    try { res = await fetchImpl('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({
        model: fast ? fastModel : model,
        // The model can spend part of its budget thinking before it writes, so small caps came back empty or cut off.
        // A higher ceiling costs nothing extra: only the tokens used are billed.
        max_tokens: Math.min(32000, Math.max(8000, maxTokens * 3)),
        system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }],
        messages: Array.isArray(content) && content[0]?.role ? content : [{ role: 'user', content }],
      }),
    }); } catch (e) { throw new ClaudeError(`Couldn't reach Claude. Check your internet connection. (${e.message})`); }
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = body?.error?.message || res.statusText;
      if (res.status === 401) throw new ClaudeError("Claude didn't accept this API key. Copy it again from console.anthropic.com (it starts with sk-ant-) and make sure nothing is cut off.");
      if (/credit balance/i.test(msg)) throw new ClaudeError('Your Claude Console account has no credit yet. In console.anthropic.com, go to Settings, Billing and add a few dollars, then try again.');
      if (res.status === 403) throw new ClaudeError(`This API key isn't allowed to do that (${msg}). Check the key's workspace in console.anthropic.com.`);
      if (res.status === 404 && /model/i.test(msg)) throw new ClaudeError(`Your account can't use the model "${fast ? fastModel : model}". Check the model name in core/claude.mjs (try claude-sonnet-5-5).`);
      if (res.status === 429) throw new ClaudeError('Claude is busy or your usage limit was reached. Try again in a minute.');
      if (res.status >= 500 || res.status === 529) throw new ClaudeError('Claude is having trouble right now. Try again in a few minutes.');
      throw new ClaudeError(`Claude said: ${msg}`);
    }
    lastStop = body.stop_reason;
    return (body.content || []).filter((c) => c.type === 'text').map((c) => c.text).join('');
  }
  let lastStop = null;

  /** Ask for JSON. Retries once if the answer isn't valid JSON. */
  async function json(opts) {
    const system = opts.system + '\n\nReply with JSON only, no other text, matching the shape described.';
    let text = await send({ ...opts, system });
    try { return parseJson(text); } catch (e1) {
      // A reply cut off for length gets more room on the retry; anything else gets a nudge.
      const cut = lastStop === 'max_tokens';
      console.error(`Claude JSON failed (stop: ${lastStop}, ${text.length} chars): ${e1.message}`);
      const maxTokens = cut ? Math.min((opts.maxTokens || 4000) * 4, 32000) : opts.maxTokens;
      text = await send({ ...opts, maxTokens, system: system + (cut ? '\nKeep it complete: shorter wording is fine, but finish the JSON.' : '\nYour last reply was not valid JSON. Reply with valid JSON only.') });
      try { return parseJson(text); } catch (e2) {
        console.error(`Claude JSON failed again (stop: ${lastStop}, ${text.length} chars): ${e2.message}`);
        throw new ClaudeError('Claude’s answer came back incomplete. Try again in a minute.');
      }
    }
  }
  /** Research with Claude's web search. Returns { text, sources }. Continues a paused turn up to 3 times. */
  async function research({ system, content, maxUses = 8, maxTokens = 6000 }) {
    if (!apiKey) throw new ClaudeError('Margo can’t write right now because it isn’t connected to Claude. (For Emily: add the key to app/config/claude.json and restart.)');
    let messages = [{ role: 'user', content }];
    const blocks = [];
    for (let i = 0; i < 4; i++) {
      let res;
      try { res = await fetchImpl('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' },
        body: JSON.stringify({ model, max_tokens: Math.min(32000, Math.max(8000, maxTokens * 2)), system, messages, tools: [{ type: 'web_search_20250305', name: 'web_search', max_uses: maxUses }] }),
      }); } catch (e) { throw new ClaudeError(`Couldn't reach Claude. (${e.message})`); }
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new ClaudeError(`Claude said: ${body?.error?.message || res.statusText}`);
      blocks.push(...(body.content || []));
      if (body.stop_reason !== 'pause_turn') break;
      messages = [...messages, { role: 'assistant', content: body.content }];
    }
    const sources = new Map();
    for (const b of blocks) {
      if (b.type === 'web_search_tool_result' && Array.isArray(b.content)) for (const r of b.content) if (r.url) sources.set(r.url, r.title || r.url);
      for (const c of b.citations || []) if (c.url) sources.set(c.url, c.title || c.url);
    }
    const text = blocks.filter((b) => b.type === 'text').map((b) => b.text).join('');
    return { text, sources: [...sources].map(([url, title]) => ({ url, title })) };
  }

  return { send, json, research, ready: Boolean(apiKey) };
}

export function parseJson(text) {
  const t = String(text).trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
  const start = t.search(/[[{]/);
  if (start < 0) throw new ClaudeError('No JSON in reply');
  return JSON.parse(t.slice(start));
}

/** Content blocks for files Claude can read directly. */
export function fileBlock({ mime, base64, text, name }) {
  if (mime === 'application/pdf') return { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: base64 }, title: name };
  if (/^image\/(png|jpeg|gif|webp)$/.test(mime)) return { type: 'image', source: { type: 'base64', media_type: mime, data: base64 } };
  return { type: 'text', text: `File: ${name}\n\n${text ?? ''}` };
}
