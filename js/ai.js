// Optional AI helper: Google Gemini API, FREE tier only, with the user's own key.
// • The key is stored ONLY on this device (localStorage). It is never synced,
//   never put in backups and never uploaded to GitHub.
// • Free tier: Google may use free-tier prompts to improve its products; daily
//   request limits apply. Do NOT enable billing on the key's Google project.
// • Everything Gemini produces is labelled AI-generated / AI-estimated.
const KEY = 'css-gemini-key', MODEL = 'css-gemini-model';
const BASE = 'https://generativelanguage.googleapis.com/v1beta';

export const ai = {
  key: () => localStorage.getItem(KEY) || '',
  model: () => localStorage.getItem(MODEL) || '',
  setKey(k) { k ? localStorage.setItem(KEY, k.trim()) : localStorage.removeItem(KEY); localStorage.removeItem(MODEL); },
  ready: () => !!localStorage.getItem(KEY),
};

// Model names and free quotas change over time. We try the user's last working
// model, then Google's "-latest" aliases, then other flash models from the list.
// A model is skipped if it has no free quota ("limit: 0"), is retired (404) or overloaded (503).
const PREFERRED = ['gemini-flash-lite-latest', 'gemini-flash-latest'];
async function listFlash() {
  const r = await fetch(`${BASE}/models?pageSize=200&key=${encodeURIComponent(ai.key())}`);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(explain(r.status, j));
  return (j.models || []).filter(m => (m.supportedGenerationMethods || []).includes('generateContent'))
    .map(m => m.name.replace('models/', ''))
    .filter(n => /flash/.test(n) && !/(image|tts|audio|live|embedding|transcribe|computer-use|robotics|preview|exp)/.test(n));
}
async function tryModel(model, body) {
  const r = await fetch(`${BASE}/models/${model}:generateContent?key=${encodeURIComponent(ai.key())}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  const msg = j?.error?.message || '';
  const skip = r.status === 404 || r.status === 503 || (r.status === 429 && /limit: 0\b/.test(msg));
  return { r, j, skip };
}
async function generate(body) {
  const listed = await listFlash().catch(e => { throw e; });
  const order = [...new Set([ai.model(), ...PREFERRED.filter(m => listed.includes(m)), ...listed.sort().reverse()].filter(Boolean))];
  let last = null;
  for (const m of order.slice(0, 8)) {
    const res = await tryModel(m, body);
    if (res.r.ok) { localStorage.setItem(MODEL, m); return res.j; }
    last = res;
    if (!res.skip) break; // real error (bad key, normal rate limit): stop
  }
  throw new Error(last ? explain(last.r.status, last.j) : 'No free Gemini model available for this key.');
}
export async function detectModel() {
  await generate({ contents: [{ role: 'user', parts: [{ text: 'Reply OK' }] }], generationConfig: { maxOutputTokens: 5 } });
  return ai.model();
}

function explain(status, j) {
  const msg = j?.error?.message || '';
  if (status === 400 && /API key/i.test(msg)) return 'The Gemini API key is not valid. Check it in Settings.';
  if (status === 403) return 'This key is not allowed to use the Gemini API (403). Create the key in Google AI Studio.';
  if (status === 429) return 'Free daily/minute limit reached. Try again later (daily limits reset around 1 pm Pakistan time).';
  if (status >= 500) return 'Gemini is temporarily unavailable. Try again in a few minutes.';
  return msg || `Gemini error ${status}`;
}

// Ask Gemini. If json=true, the reply is parsed as JSON.
export async function askAI(prompt, { json = false, temperature = 0.3 } = {}) {
  if (!ai.ready()) throw new Error('Gemini is not set up. Add your free key in Settings → AI helper.');
  if (!navigator.onLine) throw new Error('You are offline. Gemini needs internet.');
  const body = { contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig: { temperature, ...(json ? { responseMimeType: 'application/json' } : {}) } };
  const j = await generate(body);
  const text = (j.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('').trim();
  if (!text) throw new Error('Gemini returned an empty answer (it may have been blocked). Try rephrasing.');
  if (!json) return text;
  try { return JSON.parse(text.replace(/^```json\s*|```$/g, '')); } catch { throw new Error('Gemini reply could not be read. Please try again.'); }
}

// Multi-turn chat: history = [{role:'user'|'model', text}], system = instruction text.
export async function askChat(history, system) {
  if (!ai.ready()) throw new Error('Gemini is not set up. Add your free key in Settings → AI helper.');
  if (!navigator.onLine) throw new Error('You are offline. Gemini needs internet.');
  const body = { systemInstruction: { parts: [{ text: system }] }, contents: history.map(m => ({ role: m.role, parts: [{ text: m.text }] })), generationConfig: { temperature: 0.4 } };
  const j = await generate(body);
  const text = (j.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('').trim();
  if (!text) throw new Error('Gemini returned an empty answer. Try rephrasing.');
  return text;
}

export const AI_RULES = `Rules: Be accurate. Do not invent facts, quotations, references, dates or statistics; if unsure, say "not sure". Use simple English suitable for a Pakistani CSS aspirant with weak English; add short Roman Urdu clarification where helpful. This is practice help, not official FPSC content.`;
