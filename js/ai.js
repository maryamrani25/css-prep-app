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

// Pick an available "flash" text model automatically (model names change over time).
export async function detectModel() {
  const r = await fetch(`${BASE}/models?pageSize=200&key=${encodeURIComponent(ai.key())}`);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(explain(r.status, j));
  const ok = (j.models || []).filter(m => (m.supportedGenerationMethods || []).includes('generateContent'))
    .map(m => m.name.replace('models/', ''))
    .filter(n => /flash/.test(n) && !/(image|tts|audio|live|embedding|thinking-exp|lite-preview)/.test(n));
  const stable = ok.filter(n => !/(preview|exp)/.test(n));
  const pick = (stable.length ? stable : ok).sort().reverse()[0];
  if (!pick) throw new Error('No suitable free Gemini model found for this key.');
  localStorage.setItem(MODEL, pick);
  return pick;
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
  let model = ai.model() || await detectModel();
  const body = { contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig: { temperature, ...(json ? { responseMimeType: 'application/json' } : {}) } };
  let r = await fetch(`${BASE}/models/${model}:generateContent?key=${encodeURIComponent(ai.key())}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (r.status === 404) { model = await detectModel(); r = await fetch(`${BASE}/models/${model}:generateContent?key=${encodeURIComponent(ai.key())}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(explain(r.status, j));
  const text = (j.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('').trim();
  if (!text) throw new Error('Gemini returned an empty answer (it may have been blocked). Try rephrasing.');
  if (!json) return text;
  try { return JSON.parse(text.replace(/^```json\s*|```$/g, '')); } catch { throw new Error('Gemini reply could not be read. Please try again.'); }
}

export const AI_RULES = `Rules: Be accurate. Do not invent facts, quotations, references, dates or statistics; if unsure, say "not sure". Use simple English suitable for a Pakistani CSS aspirant with weak English; add short Roman Urdu clarification where helpful. This is practice help, not official FPSC content.`;
