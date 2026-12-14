// Stage 2 · M3 — Timed mock exams (MCQ + written) and answer evaluation.
// Formats are CUSTOMIZABLE PRACTICE MOCKS: the current FPSC paper pattern has not been
// verified from official material, so nothing here claims to be the official format.
// Evaluation is free: a self-assessment rubric, plus "Copy for Claude evaluation"
// (the user pastes it into a Claude chat). No paid AI API is used.
import { MCQS, WRITTEN } from './qbank.js?v=2m5b';
import { askAI, ai, AI_RULES } from './ai.js?v=2m5b';
import { P, SOURCE_LABEL, loadPractice } from './practice.js?v=2m5b';

let C = null;
export function initMock(ctx) { C = ctx; }
const RKEY = 'css-mock-run';
const words = t => (String(t || '').trim().match(/\S+/g) || []).length;
const getRun = () => { try { return JSON.parse(localStorage.getItem(RKEY)); } catch { return null; } };
const setRun = r => (r ? localStorage.setItem(RKEY, JSON.stringify(r)) : localStorage.removeItem(RKEY));
const subjOfTopic = t => (t.startsWith('PRE') ? 'PRECIS' : t.startsWith('ESSAY') ? 'ESSAY' : t.split('-')[0]);
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

// ---------- rubric (weights out of 100, scaled to the question's marks) ----------
export const RUBRIC = [
  ['relevance', 'Relevance to the question', 15, 'Answers exactly what is asked; no padding'],
  ['accuracy', 'Accuracy of information', 15, 'Facts, dates, names correct; nothing invented'],
  ['understanding', 'Understanding of the topic', 10, 'Concepts explained correctly'],
  ['structure', 'Organization and structure', 15, 'Logical order, headings, paragraphs'],
  ['analysis', 'Analytical depth', 10, 'Explains causes, effects, links — not just description'],
  ['critical', 'Critical thinking', 10, 'Weighs different views; own reasoned judgement'],
  ['evidence', 'Examples and evidence', 10, 'Relevant, correct examples/data'],
  ['language', 'Grammar and vocabulary', 10, 'Clear, correct English'],
  ['introconc', 'Introduction and conclusion', 5, 'Clear thesis/intro; conclusion that closes the argument'],
];

// ---------- written question pool ----------
function pastQs() {
  const out = [];
  for (const p of P.papers) p.questions.forEach((q, i) => out.push({ id: `pp-${p.id}-${i}`, subject: p.subject, year: p.year, q: q.text, marks: q.marks, no: q.no, source: 'pp', topic: q.topicId }));
  return out;
}
function writtenById(id) {
  if (id.startsWith('pp-')) return pastQs().find(q => q.id === id);
  const q = WRITTEN.find(x => x.id === id); return q && { ...q, subject: subjOfTopic(q.topic) };
}

// ---------- setup view ----------
export function viewMock() {
  const run = getRun();
  if (run && !run.submitted) return viewRun(run);
  const { esc } = C;
  const subs = C.SUBJECTS();
  const papers = P.papers;
  return `<a href="#/practice" class="back">← Practice</a><h1>Mock Exams</h1>
  <div class="card note">These are <b>customizable practice mocks</b>. The current official FPSC paper pattern has not been verified from FPSC material, so the format here is not claimed to be official.</div>
  <section class="card"><h3>✅ MCQ mock</h3>
    <label class="field">Subject<select id="mk-sub"><option value="">All active subjects</option>${subs.filter(s => MCQS.some(q => subjOfTopic(q.topic) === s.id)).map(s => `<option value="${s.id}">${s.icon} ${esc(s.name)}</option>`).join('')}</select></label>
    <label class="field">Number of questions<input id="mk-n" type="number" min="5" max="100" value="20"></label>
    <label class="field">Time (minutes)<input id="mk-t" type="number" min="5" max="180" value="30"></label>
    <div class="row end"><button class="btn primary" data-act="mock-mcq">Start MCQ mock</button></div></section>
  <section class="card"><h3>✍️ Written mock</h3>
    <label class="field">Questions from<select id="mk-src">
      ${papers.length ? `<option value="paper">A full past paper (choose below)</option>` : ''}
      <option value="mix">Random questions for a subject</option></select></label>
    ${papers.length ? `<label class="field">Past paper<select id="mk-paper">${papers.map(p => `<option value="${p.id}">${esc(C.SUBJ()[p.subject]?.short || p.subject)} ${p.year} (${p.questions.length} Qs)</option>`).join('')}</select></label>` : '<p class="muted sm">Import the past-paper pack (Practice → Past Papers) to use real past papers here.</p>'}
    <label class="field">Subject (for random questions)<select id="mk-wsub">${subs.map(s => `<option value="${s.id}">${s.icon} ${esc(s.name)}</option>`).join('')}</select></label>
    <label class="field">Number of questions to include<input id="mk-wn" type="number" min="1" max="12" value="3"></label>
    <label class="field">Time (minutes)<input id="mk-wt" type="number" min="10" max="240" value="180"></label>
    <div class="row end"><button class="btn primary" data-act="mock-written">Start written mock</button></div></section>
  <section class="card"><h3>Past mock results</h3>${mockHistory()}</section>`;
}
function mockHistory() {
  const { esc } = C;
  const list = P.mocksAll.filter(m => m.kind === 'mock-mcq' || m.kind === 'mock-written').sort((a, b) => b.ts - a.ts);
  return list.map(m => `<div class="opt"><span class="grow">${m.kind === 'mock-mcq' ? '✅' : '✍️'} ${esc(m.title)}</span><span class="muted sm">${m.date} · ${Math.round((m.usedSec || 0) / 60)} min</span>
    ${m.kind === 'mock-mcq' ? `<b>${m.score}/${m.total}</b><span class="pill ${m.pct >= C.S.settings.passPct ? 'st-passed' : 'st-improve'}">${m.pct}%</span>` : `<span class="muted sm">${m.answered}/${m.total} answered</span>`}
    <a class="btn ghost sm" href="#/mockresult/${m.id}">Open</a></div>`).join('') || '<p class="muted sm">No mocks yet.</p>';
}

// ---------- running ----------
const remaining = r => Math.max(0, Math.round((r.durationSec * 1000 - (r.usedMs + (r.paused ? 0 : Date.now() - r.resumedAt))) / 1000));
const fmt = s => `${String(Math.floor(s / 3600)).padStart(2, '0')}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

function viewRun(r) {
  const { esc } = C;
  const rem = remaining(r);
  const answered = r.items.filter(it => (r.type === 'mcq' ? r.answers[it] != null : words(r.answers[it]) > 0)).length;
  const id = r.items[r.i];
  const palette = r.items.map((it, i) => {
    const a = r.type === 'mcq' ? r.answers[it] != null : words(r.answers[it]) > 0;
    return `<button class="pal ${i === r.i ? 'cur' : ''} ${a ? 'ans' : ''} ${r.review[it] ? 'rev' : ''}" data-act="mock-go" data-i="${i}">${i + 1}</button>`;
  }).join('');
  let body = '';
  if (r.type === 'mcq') {
    const q = MCQS.find(x => x.id === id);
    body = `<span class="pill src-ai">${SOURCE_LABEL.ai}</span><h3 class="qtext">${esc(q.q)}</h3><div class="mcq-opts">${q.opts.map((o, i) => `<button class="mcq-opt ${r.answers[id] === i ? 'sel' : ''}" data-act="mock-pick" data-i="${i}"><span class="ol">${'ABCD'[i]}</span>${esc(o)}</button>`).join('')}</div>
      <p class="hint">Answers are checked only after you submit the whole mock.</p>`;
  } else {
    const q = writtenById(id);
    body = `<span class="pill ${q.source === 'pp' ? 'src-pp' : 'src-ai'}">${SOURCE_LABEL[q.source]}${q.year ? ' · ' + q.year : ''}</span>
      <pre class="qfull">${esc(q.q)}</pre>
      <div class="row between"><b>Your answer</b><span class="muted sm" id="mk-wc">${words(r.answers[id])} words</span></div>
      <textarea id="mk-ans" rows="16" placeholder="Write your answer. It is saved automatically on this device as you type.">${esc(r.answers[id] || '')}</textarea>`;
  }
  return `<div class="mockbar"><div><b>${esc(r.title)}</b><div class="muted sm">Question ${r.i + 1}/${r.items.length} · answered ${answered} · unanswered ${r.items.length - answered} · marked ${Object.values(r.review).filter(Boolean).length}</div></div>
    <div class="clock ${rem < 300 ? 'low' : ''}" id="mk-clock">${r.paused ? '⏸ ' : ''}${fmt(rem)}</div>
    <div class="row gap"><button class="btn ghost sm" data-act="mock-pause">${r.paused ? '▶ Resume' : '⏸ Pause'}</button><button class="btn primary sm" data-act="mock-submit">Submit</button></div></div>
  <div class="palette">${palette}</div>
  ${r.paused ? '<section class="card note">⏸ Paused. The clock is stopped. Resume when ready (in the real exam there is no pause).</section>' : `<section class="card">${body}
  <div class="row between" style="margin-top:12px"><button class="btn ghost" data-act="mock-nav" data-d="-1" ${r.i === 0 ? 'disabled' : ''}>← Previous</button>
    <button class="btn ghost ${r.review[id] ? 'has' : ''}" data-act="mock-review">${r.review[id] ? '⚑ Marked for review' : '⚐ Mark for review'}</button>
    <button class="btn ghost" data-act="mock-nav" data-d="1" ${r.i === r.items.length - 1 ? 'disabled' : ''}>Next →</button></div></section>`}`;
}
export function wireMock() {
  const r = getRun(); const { $ } = C;
  const ta = $('#mk-ans');
  if (ta && r) ta.oninput = () => { const cur = getRun(); cur.answers[cur.items[cur.i]] = ta.value; setRun(cur); $('#mk-wc').textContent = words(ta.value) + ' words'; };
}
// Clock tick + auto-submit
setInterval(() => {
  const r = getRun(); if (!r || r.submitted || r.paused || !C) return;
  const el = document.getElementById('mk-clock');
  const rem = remaining(r);
  if (el) { el.textContent = fmt(rem); el.classList.toggle('low', rem < 300); }
  if (rem <= 0) { submitRun(true); }
}, 1000);
// Save on close/hide (answers are already saved on every keystroke)
window.addEventListener('pagehide', () => { const r = getRun(); if (r && !r.paused && !r.submitted) { r.usedMs += Date.now() - r.resumedAt; r.resumedAt = Date.now(); setRun(r); } });

function startRun(type, title, items, minutes, extra = {}) {
  if (!items.length) { C.toast('No questions available for these choices.'); return; }
  const existing = getRun();
  if (existing && !existing.submitted && !confirm('A mock is already in progress. Discard it and start a new one?')) return;
  setRun({ id: C.uid(), type, title, items, i: 0, answers: {}, review: {}, durationSec: Math.round(minutes * 60), usedMs: 0, resumedAt: Date.now(), paused: false, startedDate: C.today(), ...extra });
  location.hash = '#/mock'; C.render();
}

async function submitRun(auto) {
  const r = getRun(); if (!r || r.submitted) return;
  const { db } = C;
  if (!r.paused) { r.usedMs += Date.now() - r.resumedAt; r.resumedAt = Date.now(); }
  r.submitted = true; setRun(r);
  const usedSec = Math.min(r.durationSec, Math.round(r.usedMs / 1000));
  let rec;
  if (r.type === 'mcq') {
    const qs = r.items.map(id => MCQS.find(q => q.id === id));
    let score = 0;
    for (const q of qs) {
      const a = r.answers[q.id];
      if (a == null) continue;
      const ok = a === q.ans; if (ok) score++;
      const at = await db.put('attempts', { id: C.uid(), qid: q.id, topic: q.topic, subject: subjOfTopic(q.topic), chosen: a, correct: ok, date: C.today(), ts: Date.now(), sessionId: r.id, mode: 'mock' });
      P.attempts.push(at);
    }
    rec = { id: r.id, kind: 'mock-mcq', title: r.title, date: C.today(), ts: Date.now(), total: qs.length, answered: qs.filter(q => r.answers[q.id] != null).length, score, pct: Math.round(score / qs.length * 100), usedSec, durationSec: r.durationSec, items: r.items, answers: r.answers, topics: [...new Set(qs.map(q => q.topic))], auto };
  } else {
    const answerIds = {};
    for (const id of r.items) {
      const text = r.answers[id] || ''; if (!words(text)) continue;
      const q = writtenById(id);
      const a = await db.put('answers', { id: C.uid(), qid: id, source: q.source, subject: q.subject, topic: q.topic || null, question: q.q.slice(0, 4000), year: q.year || null, marks: q.marks || null, text, words: words(text), status: 'submitted', submittedAt: C.today(), created: C.today(), mockId: r.id, evals: [] });
      answerIds[id] = a.id; P.answers.push(a);
    }
    rec = { id: r.id, kind: 'mock-written', title: r.title, date: C.today(), ts: Date.now(), total: r.items.length, answered: Object.keys(answerIds).length, usedSec, durationSec: r.durationSec, items: r.items, answerIds, auto };
  }
  await db.put('mocks', rec);
  setRun(null);
  await loadPractice();
  C.Sync.scheduleSync();
  C.toast(auto ? '⏰ Time is up — mock submitted automatically' : 'Mock submitted ✓');
  location.hash = '#/mockresult/' + rec.id; C.render();
}

// ---------- results ----------
export function viewMockResult(id) {
  const { esc } = C;
  const m = P.mocksAll.find(x => x.id === id);
  if (!m) return '<p class="muted">Result not found.</p>';
  const head = `<a href="#/mock" class="back">← Mock Exams</a><h1>${esc(m.title)}</h1><div class="muted sm">${m.date} · time used ${Math.round(m.usedSec / 60)} of ${Math.round(m.durationSec / 60)} min${m.auto ? ' · auto-submitted when time ran out' : ''} · customizable practice mock</div>`;
  if (m.kind === 'mock-mcq') {
    const qs = m.items.map(i => MCQS.find(q => q.id === i)).filter(Boolean);
    return head + `<section class="stats"><div class="card stat"><b>${m.score}/${m.total}</b><span>Score</span><em>${m.pct}%</em></div>
      <div class="card stat"><b>${m.answered}</b><span>Answered</span><em>${m.total - m.answered} left blank</em></div>
      <div class="card stat"><b>${m.pct >= C.S.settings.passPct ? 'Passed' : 'Below pass mark'}</b><span>Pass mark ${C.S.settings.passPct}%</span><em>practice result</em></div></section>
      <section class="card"><h3>Answer review</h3>${qs.map((q, i) => { const a = m.answers[q.id]; const ok = a === q.ans; return `<div class="review"><b>${i + 1}. ${esc(q.q)}</b><div class="sm">${a == null ? '<span class="muted">Not answered</span>' : `Your answer: <span class="${ok ? 'ok-t' : 'bad-t'}">${esc(q.opts[a])}</span>`}${ok ? ' ✓' : ` · Correct: <span class="ok-t">${esc(q.opts[q.ans])}</span>`}</div><div class="muted sm">${esc(q.exp)}</div></div>`; }).join('')}</section>`;
  }
  return head + `<section class="card"><h3>Your answers</h3>${m.items.map((qid, i) => {
    const aid = m.answerIds[qid]; const a = P.answers.find(x => x.id === aid); const q = writtenById(qid);
    return `<div class="review"><b>Q${i + 1}.</b> ${esc((q?.q || '').slice(0, 200))}${(q?.q || '').length > 200 ? '…' : ''}
      <div class="sm">${a ? `${a.words} words · ${evalSummary(a)}` : '<span class="muted">Not answered</span>'}</div>
      ${a ? `<a class="btn ghost sm" href="#/evaluate/${a.id}">Evaluate →</a>` : ''}</div>`;
  }).join('')}</section>`;
}
function evalSummary(a) {
  const e = (a.evals || []).slice(-1)[0];
  if (!e) return '<span class="muted">not evaluated yet</span>';
  return `${EVAL_LABEL[e.kind]}: <b>${e.marks}/${e.outOf}</b>`;
}

// ---------- evaluation ----------
export const EVAL_LABEL = { self: 'Self-assessed', claude: 'AI-estimated (Claude)', gemini: 'AI-estimated (Gemini)' };
export function viewEvaluate(aid) {
  const { esc } = C;
  const a = P.answers.find(x => x.id === aid);
  if (!a) return '<p class="muted">Answer not found.</p>';
  const outOf = guessMarks(a);
  const prev = (a.evals || []).map(e => `<div class="review"><div class="sm"><span class="pill ${e.kind === 'self' ? '' : 'src-ai'}">${e.kind === 'self' ? 'Self-assessed' : EVAL_LABEL[e.kind] + ' marks — not official FPSC marks'}</span> <b>${e.marks}/${e.outOf}</b> <span class="muted">${e.date}</span></div>${e.notes ? `<pre class="qfull">${esc(e.notes)}</pre>` : ''}</div>`).join('');
  return `<a href="#/answers" class="back">← My Answers</a><h1>Evaluate answer</h1>
  <section class="card"><span class="pill ${a.source === 'pp' ? 'src-pp' : 'src-ai'}">${SOURCE_LABEL[a.source]}${a.year ? ' · ' + a.year : ''}</span>
    <pre class="qfull">${esc(a.question)}</pre><details><summary class="muted">Show my answer (${a.words} words)</summary><pre class="qfull">${esc(a.text)}</pre></details></section>
  <section class="card"><h3>🤖 Evaluate with Gemini (free, inside the app)</h3>
    <p class="muted sm">${ai.ready() ? 'Uses your free Gemini key. Marks are an <b>AI estimate, not official FPSC marking</b>.' : 'Set up your free Gemini key in Settings → AI helper to use this. Or use the options below.'}</p>
    <div class="row gap"><button class="btn primary" data-act="ev-gemini" data-id="${a.id}" ${ai.ready() ? '' : 'disabled'}>🤖 Evaluate with Gemini</button></div></section>
  <section class="card"><h3>Option 1 — Evaluate with Claude (free, copy & paste)</h3>
    <p class="muted sm">Copies your question, answer and the marking rubric. Paste it into a Claude chat, then paste Claude's reply below. Claude's marks are an <b>AI estimate, not official FPSC marking</b>, and cannot guarantee real exam marks.</p>
    <label class="field">Marks this question carries<input id="ev-out" type="number" min="1" max="100" value="${outOf}"></label>
    <div class="row gap"><button class="btn primary" data-act="ev-copy" data-id="${a.id}">📋 Copy for Claude evaluation</button></div>
    <label class="field">Paste Claude's evaluation here<textarea id="ev-claude" rows="8" placeholder="Paste the full reply (strengths, weaknesses, missing points, improved outline)…"></textarea></label>
    <label class="field">AI-estimated marks from that reply<input id="ev-claude-m" type="number" min="0" step="0.5"></label>
    <div class="row end"><button class="btn ghost" data-act="ev-save-claude" data-id="${a.id}">Save Claude's evaluation</button></div></section>
  <section class="card"><h3>Option 2 — Self-assessment with the rubric</h3>
    <p class="muted sm">Score yourself honestly on each criterion (0 = missing, full = excellent). Total is scaled to the question's marks.</p>
    ${RUBRIC.map(([k, label, w, hint]) => `<div class="rub"><div class="grow"><b>${label}</b> <span class="muted sm">(${w})</span><div class="muted sm">${hint}</div></div><input type="number" min="0" max="${w}" step="1" data-rub="${k}" data-w="${w}" placeholder="0–${w}"></div>`).join('')}
    <label class="field">Notes: missing points, what to improve<textarea id="ev-notes" rows="4"></textarea></label>
    <div class="row between"><span id="ev-total" class="muted">Total: –</span><button class="btn primary" data-act="ev-save-self" data-id="${a.id}">Save self-assessment</button></div></section>
  <section class="card"><h3>Previous evaluations</h3>${prev || '<p class="muted sm">None yet.</p>'}</section>`;
}
function guessMarks(a) {
  if (a.subject === 'ESSAY') return 100;
  const m = String(a.marks || '').match(/^\d+/);
  if (m) return +m[0];
  return a.source === 'pp' ? 20 : (a.words > 400 ? 20 : 10);
}
export function wireEvaluate() {
  const { $ } = C;
  const inputs = document.querySelectorAll('[data-rub]'); if (!inputs.length) return;
  const upd = () => { const out = +$('#ev-out').value || 20; let s = 0; inputs.forEach(i => (s += Math.min(+i.dataset.w, Math.max(0, +i.value || 0)))); $('#ev-total').textContent = `Total: ${s}/100 → ${Math.round(s / 100 * out * 2) / 2}/${out} marks (self-assessed)`; };
  inputs.forEach(i => (i.oninput = upd)); $('#ev-out').oninput = upd;
}
function claudePrompt(a, outOf) {
  return `Please evaluate my CSS exam answer as a strict but fair examiner.

IMPORTANT RULES:
- Give an AI-ESTIMATED mark out of ${outOf}. State clearly that it is not official FPSC marking and cannot guarantee real exam marks.
- Do not invent facts, quotations, references or statistics. If you are unsure whether a fact in my answer is correct, say so.
- If the question is unclear or my answer is too short to judge reliably, say that instead of guessing.

QUESTION (${a.source === 'pp' ? 'past paper, CSPs compilation' + (a.year ? ', ' + a.year : '') : 'AI-generated practice question'}; marks: ${outOf}):
${a.question}

MY ANSWER (${a.words} words):
${a.text}

Evaluate against these criteria (weights out of 100):
${RUBRIC.map(([, l, w]) => `- ${l} (${w})`).join('\n')}

Please give:
1. Estimated marks out of ${outOf} (and score per criterion)
2. Strengths
3. Weaknesses
4. Missing points
5. Specific suggestions for improvement (including grammar/vocabulary corrections)
6. An improved outline or a short sample improved answer
Use simple English; add a short Roman Urdu note where a concept needs clarification.`;
}

// ---------- actions ----------
export async function mockAction(act, el) {
  const { $, db } = C;
  const r = getRun();
  if (act === 'mock-mcq') {
    const s = $('#mk-sub').value, n = Math.max(5, Math.min(100, +$('#mk-n').value || 20)), t = Math.max(5, Math.min(180, +$('#mk-t').value || 30));
    const ids = new Set(C.SUBJECTS().map(x => x.id));
    const pool = MCQS.filter(q => ids.has(subjOfTopic(q.topic)) && (!s || subjOfTopic(q.topic) === s));
    startRun('mcq', `MCQ mock — ${s ? C.SUBJ()[s].name : 'All subjects'}`, shuffle(pool).slice(0, n).map(q => q.id), t);
    return true;
  }
  if (act === 'mock-written') {
    const src = $('#mk-src').value, n = Math.max(1, Math.min(12, +$('#mk-wn').value || 3)), t = Math.max(10, Math.min(240, +$('#mk-wt').value || 180));
    if (src === 'paper') {
      const p = P.papers.find(x => x.id === $('#mk-paper').value);
      const items = p.questions.map((_, i) => `pp-${p.id}-${i}`);
      startRun('written', `${C.SUBJ()[p.subject]?.name || p.subject} ${p.year} — past paper mock`, items, t);
    } else {
      const s = $('#mk-wsub').value;
      const pool = [...WRITTEN.filter(q => subjOfTopic(q.topic) === s).map(q => q.id), ...pastQs().filter(q => q.subject === s).map(q => q.id)];
      startRun('written', `Written mock — ${C.SUBJ()[s].name}`, shuffle(pool).slice(0, n), t);
    }
    return true;
  }
  if (!r && act.startsWith('mock-') && act !== 'mock-go') return false;
  if (act === 'mock-pick') { r.answers[r.items[r.i]] = +el.dataset.i; setRun(r); C.render(); return true; }
  if (act === 'mock-nav') { r.i = Math.max(0, Math.min(r.items.length - 1, r.i + +el.dataset.d)); setRun(r); C.render(); window.scrollTo(0, 0); return true; }
  if (act === 'mock-go' && r) { r.i = +el.dataset.i; setRun(r); C.render(); return true; }
  if (act === 'mock-review') { const id = r.items[r.i]; r.review[id] = !r.review[id]; setRun(r); C.render(); return true; }
  if (act === 'mock-pause') {
    if (r.paused) { r.paused = false; r.resumedAt = Date.now(); } else { r.usedMs += Date.now() - r.resumedAt; r.paused = true; }
    setRun(r); C.render(); return true;
  }
  if (act === 'mock-submit') {
    const unanswered = r.items.filter(it => (r.type === 'mcq' ? r.answers[it] == null : !words(r.answers[it]))).length;
    const marked = Object.values(r.review).filter(Boolean).length;
    if (!confirm(`Submit this mock now?\n\nUnanswered: ${unanswered}\nMarked for review: ${marked}\n\nYou cannot change answers after submitting.`)) return true;
    await submitRun(false); return true;
  }
  if (act === 'ev-copy') {
    const a = P.answers.find(x => x.id === el.dataset.id);
    const txt = claudePrompt(a, +$('#ev-out').value || guessMarks(a));
    try { await navigator.clipboard.writeText(txt); C.toast('Copied ✓ — paste it into a Claude chat'); }
    catch { C.modal(`<h3>Copy this text</h3><textarea rows="14" readonly>${C.esc(txt)}</textarea><div class="row end"><button class="btn primary" data-act="modal-close">Close</button></div>`); }
    return true;
  }
  if (act === 'ev-gemini') {
    const a = P.answers.find(x => x.id === el.dataset.id);
    const outOf = +$('#ev-out').value || guessMarks(a);
    el.disabled = true; el.textContent = '🤖 Gemini is reading your answer…';
    try {
      const r = await askAI(`${AI_RULES}
You are a strict but fair CSS examiner. Evaluate the answer below. If the answer is too short or the question unclear to judge reliably, set "reliable": false and explain in "note".
QUESTION (${a.source === 'pp' ? 'past paper' : 'practice question'}, ${outOf} marks):
${a.question}
ANSWER (${a.words} words):
${a.text}
Criteria and weights (out of 100): ${RUBRIC.map(([k, l, w]) => `${k}=${l} (${w})`).join('; ')}.
Return JSON: {"reliable": boolean, "note": string, "criteria": {${RUBRIC.map(([k]) => `"${k}": number`).join(', ')}}, "marks": number out of ${outOf}, "strengths": [strings], "weaknesses": [strings], "missing_points": [strings], "suggestions": [strings, include grammar/vocabulary corrections], "improved_outline": string, "roman_urdu_tip": string}.`, { json: true, temperature: 0.2 });
      const crit = r.criteria || {};
      const notes = [r.reliable === false ? '⚠ Gemini says this evaluation may not be reliable: ' + (r.note || '') : (r.note || ''),
        '\nSTRENGTHS:\n- ' + (r.strengths || []).join('\n- '), '\nWEAKNESSES:\n- ' + (r.weaknesses || []).join('\n- '),
        '\nMISSING POINTS:\n- ' + (r.missing_points || []).join('\n- '), '\nSUGGESTIONS:\n- ' + (r.suggestions || []).join('\n- '),
        '\nIMPROVED OUTLINE:\n' + (r.improved_outline || ''), r.roman_urdu_tip ? '\nROMAN URDU TIP: ' + r.roman_urdu_tip : '',
        '\nCRITERIA: ' + RUBRIC.map(([k, l, w]) => `${l} ${crit[k] ?? '?'}/${w}`).join(', ')].join('\n').trim();
      const ev = { kind: 'gemini', marks: Math.min(outOf, Math.max(0, Math.round((+r.marks || 0) * 2) / 2)), outOf, criteria: crit, reliable: r.reliable !== false, notes, date: C.today() };
      a.evals = [...(a.evals || []), ev];
      const saved = await db.put('answers', a); P.answers = P.answers.map(x => (x.id === saved.id ? saved : x));
      C.Sync.scheduleSync(); C.toast('Gemini evaluation saved ✓');
    } catch (e) { C.toast('⚠ ' + e.message); }
    C.render(); return true;
  }
  if (act === 'ev-save-claude' || act === 'ev-save-self') {
    const a = P.answers.find(x => x.id === el.dataset.id);
    const outOf = +$('#ev-out').value || guessMarks(a);
    let ev;
    if (act === 'ev-save-claude') {
      const notes = $('#ev-claude').value.trim(), mk = $('#ev-claude-m').value;
      if (!notes || mk === '') { C.toast('Paste the evaluation and enter the AI-estimated marks'); return true; }
      ev = { kind: 'claude', marks: Math.min(outOf, Math.max(0, +mk)), outOf, notes, date: C.today() };
    } else {
      const crit = {}; let s = 0, filled = 0;
      document.querySelectorAll('[data-rub]').forEach(i => { if (i.value !== '') filled++; const v = Math.min(+i.dataset.w, Math.max(0, +i.value || 0)); crit[i.dataset.rub] = v; s += v; });
      if (filled < RUBRIC.length) { C.toast('Score all 9 criteria first'); return true; }
      ev = { kind: 'self', marks: Math.round(s / 100 * outOf * 2) / 2, outOf, pct: s, criteria: crit, notes: $('#ev-notes').value.trim(), date: C.today() };
    }
    a.evals = [...(a.evals || []), ev];
    const saved = await db.put('answers', a);
    P.answers = P.answers.map(x => (x.id === saved.id ? saved : x));
    C.Sync.scheduleSync(); C.toast('Evaluation saved ✓'); C.render(); return true;
  }
  return false;
}
