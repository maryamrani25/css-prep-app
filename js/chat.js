// AI chat panel (split screen on laptop, bottom sheet on mobile).
// Uses the free Gemini key from Settings. Knows what is open on the current page.
// Conversations are saved in the 'chats' store (synced privately to your account).
import { askChat, ai } from './ai.js?v=3ui';

let C = null;
export function initChat(ctx) { C = ctx; }
export const CH = { list: [], cur: null, view: 'chat', sending: false };
export async function loadChats() {
  CH.list = (await C.db.all('chats')).filter(c => !c.deleted).sort((a, b) => (b.updated || 0) - (a.updated || 0));
}

const SYSTEM = ctx => `You are "CSS Prep Tutor", a friendly study assistant for a Pakistani student preparing for the CSS (FPSC) exam CE-2028. Her English is weak and she is a beginner.
Rules:
- Be accurate. Never invent facts, dates, quotations, statistics or references. If unsure, say "I am not sure — please verify".
- Explain concepts simply; when helpful add a short Roman Urdu explanation (Urdu in Latin letters). Write exam-style answers in simple, correct English.
- You are not FPSC. Anything you write (questions, marks, model answers) is AI-generated practice, not official.
- Keep answers focused and well structured (short headings, bullet points). Use **bold** for key terms.
- Her compulsory subjects: English Essay, Précis & Composition, General Science & Ability, Current Affairs, Pakistan Affairs, Islamic Studies; optional: Computer Science.
Current screen context (what she is looking at now):
${ctx || 'General — no specific item open.'}`;

const QUICK = [
  ['🇵🇰 Samjhao', 'Is ko aasaan alfaaz mein Roman Urdu mein samjhao, phir 3 key points English mein do.'],
  ['💡 Example do', 'Give 2 clear, real examples (Pakistan-related where possible) for this.'],
  ['❓ Quiz lo', 'Quiz me: ask 3 MCQs on this one at a time. Wait for my answer before revealing each answer.'],
  ['📝 Outline banao', 'Make a CSS exam answer outline for this: introduction, 4–6 headings with key points, examples, conclusion.'],
  ['📖 Lafz batao', 'List 5 useful advanced English words for writing about this topic, with meaning, Roman Urdu meaning and one example sentence each.'],
];

const escHtml = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function md(t) { // tiny safe markdown: escape first, then **bold**, *italic*, headings, bullet lists
  const lines = escHtml(t).split('\n'); let out = '', inList = false;
  for (let l of lines) {
    l = l.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(^|\s)\*(\S.+?)\*(?=\s|$)/g, '$1<i>$2</i>').replace(/`([^`]+)`/g, '<code>$1</code>');
    const li = l.match(/^\s*(?:[-*•]|\d+[.)])\s+(.*)/);
    if (li) { if (!inList) { out += '<ul>'; inList = true; } out += `<li>${li[1]}</li>`; continue; }
    if (inList) { out += '</ul>'; inList = false; }
    const h = l.match(/^#{1,4}\s+(.*)/);
    out += h ? `<b>${h[1]}</b><br>` : (l.trim() ? l + '<br>' : '<br>');
  }
  return out + (inList ? '</ul>' : '');
}

export function mountChat() {
  if (document.getElementById('chat')) return;
  const fab = document.createElement('button'); fab.className = 'chat-fab'; fab.dataset.act = 'chat-open'; fab.innerHTML = '💬 <span>Ask AI</span>'; fab.title = 'Open AI tutor (split screen)';
  const panel = document.createElement('aside'); panel.id = 'chat'; panel.className = 'chat'; panel.setAttribute('aria-label', 'AI tutor');
  document.body.append(fab, panel);
  renderChat();
}

export function renderChat() {
  const p = document.getElementById('chat'); if (!p) return;
  const ctx = C.pageContext();
  if (CH.view === 'history') {
    p.innerHTML = `<div class="chat-head"><b>🗂️ Chat history</b><button class="btn ghost sm" data-act="chat-back">← Back</button><button class="btn ghost sm" data-act="chat-close" title="Close">✕</button></div>
      <div class="chat-hist">${CH.list.map(c => `<div class="opt" data-act="chat-load" data-id="${c.id}"><span class="grow">${escHtml(c.title)}</span><span class="muted sm">${new Date(c.updated).toLocaleDateString()}</span><button class="btn ghost sm" data-act="chat-del" data-id="${c.id}" title="Delete">🗑</button></div>`).join('') || '<p class="muted sm">No saved chats yet.</p>'}</div>`;
    return;
  }
  const msgs = CH.cur?.messages || [];
  p.innerHTML = `<div class="chat-head"><b>🤖 AI Tutor</b><button class="btn ghost sm" data-act="chat-new" title="New chat">＋</button><button class="btn ghost sm" data-act="chat-history" title="History">🗂️</button><button class="btn ghost sm" data-act="chat-close" title="Close">✕</button></div>
  <div class="chat-ctx">📍 ${ctx ? 'Looking at: ' + escHtml(ctx.split('\n')[0].slice(0, 120)) : 'General chat'} · <span title="Free Gemini">Gemini free tier</span></div>
  <div class="chat-msgs" id="chat-msgs">
    ${!ai.ready() ? `<div class="msg a"><span class="lbl">Setup needed</span>Add your free Gemini key in <a href="#/settings" style="color:var(--accent-d);font-weight:700">Settings → AI helper</a> to use the tutor.</div>` : ''}
    ${!msgs.length && ai.ready() ? `<div class="msg a"><span class="lbl">AI Tutor</span>Assalam o Alaikum! 👋 Kuch bhi poochein — concept, MCQ, answer outline, ya lafz ka matlab. Main is page par jo khula hai, woh bhi dekh sakti hoon.<br><br><i>Note: my answers are AI-generated practice help, not official FPSC content.</i></div>` : ''}
    ${msgs.map(m => `<div class="msg ${m.role === 'user' ? 'u' : 'a'}">${m.role === 'user' ? escHtml(m.text).replace(/\n/g, '<br>') : '<span class="lbl">🤖 AI-generated</span>' + md(m.text)}</div>`).join('')}
    ${CH.sending ? '<div class="msg a typing">Typing…</div>' : ''}
  </div>
  <div class="chat-quick">${QUICK.map(([l], i) => `<button data-act="chat-quick" data-i="${i}" ${!ai.ready() || CH.sending ? 'disabled' : ''}>${l}</button>`).join('')}</div>
  <div class="chat-in"><textarea id="chat-text" rows="1" placeholder="Apna sawal likhein… (Enter = send, Shift+Enter = new line)" ${!ai.ready() ? 'disabled' : ''}></textarea><button class="btn primary" data-act="chat-send" ${!ai.ready() || CH.sending ? 'disabled' : ''}>➤</button></div>`;
  const box = document.getElementById('chat-msgs'); box.scrollTop = box.scrollHeight;
  const ta = document.getElementById('chat-text');
  if (ta) ta.onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(ta.value); } };
}

async function send(text) {
  text = String(text || '').trim(); if (!text || CH.sending) return;
  if (!CH.cur) CH.cur = { id: C.uid(), title: text.slice(0, 60), messages: [], created: Date.now() };
  const ctx = C.pageContext();
  CH.cur.messages.push({ role: 'user', text, ctx: ctx ? ctx.split('\n')[0].slice(0, 120) : '' });
  CH.sending = true; renderChat();
  try {
    const hist = CH.cur.messages.slice(-12).map(m => ({ role: m.role, text: m.text }));
    const reply = await askChat(hist, SYSTEM(ctx));
    CH.cur.messages.push({ role: 'model', text: reply });
  } catch (e) {
    CH.cur.messages.push({ role: 'model', text: '⚠ ' + e.message });
  }
  CH.sending = false;
  CH.cur.updated = Date.now();
  CH.cur = await C.db.put('chats', CH.cur);
  CH.list = [CH.cur, ...CH.list.filter(c => c.id !== CH.cur.id)];
  C.Sync.scheduleSync(); renderChat();
}

export async function chatAction(act, el) {
  if (act === 'chat-open') { document.body.classList.add('chat-open'); CH.view = 'chat'; renderChat(); setTimeout(() => document.getElementById('chat-text')?.focus(), 300); return true; }
  if (act === 'chat-close') { document.body.classList.remove('chat-open'); return true; }
  if (act === 'chat-send') { send(document.getElementById('chat-text').value); return true; }
  if (act === 'chat-quick') { send(QUICK[+el.dataset.i][1]); return true; }
  if (act === 'chat-new') { CH.cur = null; CH.view = 'chat'; renderChat(); return true; }
  if (act === 'chat-history') { CH.view = 'history'; renderChat(); return true; }
  if (act === 'chat-back') { CH.view = 'chat'; renderChat(); return true; }
  if (act === 'chat-load') { CH.cur = CH.list.find(c => c.id === el.dataset.id) || null; CH.view = 'chat'; renderChat(); return true; }
  if (act === 'chat-del') {
    const c = CH.list.find(x => x.id === el.dataset.id);
    if (c && confirm('Delete this chat?')) { await C.db.put('chats', { ...c, deleted: true }); CH.list = CH.list.filter(x => x.id !== c.id); if (CH.cur?.id === c.id) CH.cur = null; C.Sync.scheduleSync(); }
    renderChat(); return true;
  }
  return false;
}
