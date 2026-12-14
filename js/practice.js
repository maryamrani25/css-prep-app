// Stage 2 · M2 — Practice: MCQs, written answers, past papers.
// Every question shows its source label. AI questions are never shown as past papers.
import { MCQS, WRITTEN, BANK_VERSION } from './qbank.js?v=41';
import { askAI, ai, AI_RULES } from './ai.js?v=41';

let C = null; // context from app.js: { S, db, $, esc, uid, toast, modal, closeModal, render, Sync, today, UNITS(), SUBJ(), SUBJECTS() }
export const P = { attempts: [], answers: [], papers: [], bookmarks: {}, practice: [], mocksAll: [] };
export function initPractice(ctx) { C = ctx; }

export async function loadPractice() {
  const { db } = C;
  P.attempts = await db.all('attempts');
  P.answers = await db.all('answers');
  P.papers = (await db.all('papers')).sort((a, b) => a.subject.localeCompare(b.subject) || a.year.localeCompare(b.year));
  P.bookmarks = Object.fromEntries((await db.all('bookmarks')).filter(b => b.on).map(b => [b.id, true]));
  P.mocksAll = await db.all('mocks');
  P.practice = P.mocksAll.filter(m => ['practice', 'mock-mcq'].includes(m.kind)).sort((a, b) => b.ts - a.ts);
}

export const SOURCE_LABEL = {
  ai: '🤖 AI-generated practice question',
  pp: '📄 Past paper (CSPs compilation)',
  verified: '📘 Verified reference material',
};
const DIFF = { E: 'Easy', M: 'Medium', H: 'Hard' };
const words = t => (t.trim().match(/\S+/g) || []).length;

// ---------- helpers ----------
function topicInfo(topicId) {
  const u = C.UNITS().find(x => x.topicId === topicId);
  return u ? { subject: u.subject, title: u.topic, ref: u.ref.replace(/, [^,]*$/, '') + ', ' + u.topicRef } : { subject: topicId?.split('-')[0], title: topicId, ref: '' };
}
const subjOfTopic = t => (t.startsWith('PRE') ? 'PRECIS' : t.startsWith('ESSAY') ? 'ESSAY' : t.split('-')[0]);
const activeMcqs = () => { const ids = new Set(C.SUBJECTS().map(s => s.id)); return MCQS.filter(q => ids.has(subjOfTopic(q.topic))); };
export function qStats() {
  const by = {};
  for (const a of P.attempts) {
    const s = (by[a.qid] ||= { n: 0, right: 0, last: null, lastTs: 0 });
    s.n++; if (a.correct) s.right++;
    if (a.ts > s.lastTs) { s.lastTs = a.ts; s.last = a.correct; }
  }
  return by;
}
function pastQuestions() {
  const out = [];
  for (const p of P.papers) p.questions.forEach((q, i) => out.push({
    id: `pp-${p.id}-${i}`, paperId: p.id, year: p.year, subject: p.subject, topic: q.topicId, autoLinked: q.autoLinked,
    no: q.no, q: q.text, marks: q.marks, flags: p.flags, source: 'pp', type: p.subject === 'ESSAY' ? 'essay' : 'long',
  }));
  return out;
}
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

// ---------- Practice hub ----------
export function viewPractice() {
  const { esc } = C;
  const st = qStats(), mcqs = activeMcqs();
  const attempted = mcqs.filter(q => st[q.id]).length;
  const tot = P.attempts.length, right = P.attempts.filter(a => a.correct).length;
  const submitted = P.answers.filter(a => a.status === 'submitted').length;
  const recent = P.practice.slice(0, 6).map(r => `<div class="opt"><span class="grow">${esc(r.title)}</span><span class="muted sm">${r.date}</span><b>${r.score}/${r.total}</b><span class="pill ${r.pct >= C.S.settings.passPct ? 'st-passed' : 'st-improve'}">${r.pct}%</span></div>`).join('');
  return `<h1>Practice</h1>
  <p class="muted">Every question shows where it comes from. AI-generated questions are practice material — never official FPSC questions.</p>
  <section class="stats">
    <div class="card stat"><b>${attempted}/${mcqs.length}</b><span>MCQs attempted</span><em>${mcqs.length - attempted} not yet tried</em></div>
    <div class="card stat"><b>${tot ? Math.round(right / tot * 100) : 0}%</b><span>MCQ accuracy</span><em>${right} right · ${tot - right} wrong</em></div>
    <div class="card stat"><b>${submitted}</b><span>Written answers submitted</span><em>${P.answers.length - submitted} drafts</em></div>
    <div class="card stat"><b>${P.papers.length}</b><span>Past papers loaded</span><em>${P.papers.length ? pastQuestions().length + ' questions' : 'import needed'}</em></div>
  </section>
  <div class="grid">
    <a class="card hub" href="#/mcq"><div class="hub-i">✅</div><h3>MCQ Practice</h3><p class="muted sm">By subject or topic · difficulty · random, unattempted, mistakes or bookmarks</p></a>
    <a class="card hub" href="#/written"><div class="hub-i">✍️</div><h3>Written Practice</h3><p class="muted sm">Short, long, conceptual and analytical questions · word count · save drafts</p></a>
    <a class="card hub" href="#/papers"><div class="hub-i">📄</div><h3>Past Papers</h3><p class="muted sm">CSPs compilation · Essay, Précis, GSA, Islamiat, Pak Affairs, Current Affairs</p></a>
    <a class="card hub" href="#/mock"><div class="hub-i">⏱️</div><h3>Mock Exams</h3><p class="muted sm">Timed MCQ and written mocks · countdown · mark for review · auto-save</p></a>
    <a class="card hub" href="#/revision"><div class="hub-i">🔁</div><h3>Revision Center</h3><p class="muted sm">Today's and overdue revisions · weak topics · mistakes · history</p></a>
    <a class="card hub" href="#/analytics"><div class="hub-i">📊</div><h3>Analytics</h3><p class="muted sm">Accuracy by subject and topic · strongest/weakest · trends</p></a>
    <a class="card hub" href="#/vocab"><div class="hub-i">🔤</div><h3>Vocabulary</h3><p class="muted sm">Save words with meaning, Roman Urdu, synonyms · daily spaced practice</p></a>
    <a class="card hub" href="#/news"><div class="hub-i">📰</div><h3>Newspaper Log</h3><p class="muted sm">Facts, summary and arguments from what you read · linked to syllabus</p></a>
    <a class="card hub" href="#/library"><div class="hub-i">📚</div><h3>My Library</h3><p class="muted sm">Private PDFs, notes, papers, slides, photos · folders · tags · linked to topics</p></a>
    <a class="card hub" href="#/feed"><div class="hub-i">📥</div><h3>Daily Content</h3><p class="muted sm">Your content desk: newspaper links, books, notes, word/quote of the day</p></a>
    <a class="card hub" href="#/answers"><div class="hub-i">🗂️</div><h3>My Answers</h3><p class="muted sm">All drafts and submitted written answers</p></a>
  </div>
  <section class="card"><h3>My recent results</h3>${recent || '<p class="muted sm">No practice sessions yet.</p>'}</section>
  <p class="hint">Question bank: ${MCQS.length} MCQs and ${WRITTEN.length} written questions (${BANK_VERSION}), all AI-generated and linked to official FPSC syllabus topics. More will be added over time.</p>`;
}

// ---------- MCQ setup ----------
const SKEY = 'css-mcq-session';
export function viewMcq() {
  const { esc } = C;
  const run = getSession();
  if (run && !run.finished) return viewMcqRun(run);
  if (run && run.finished) return viewMcqResult(run);
  const subs = C.SUBJECTS().filter(s => activeMcqs().some(q => subjOfTopic(q.topic) === s.id));
  return `<a href="#/practice" class="back">← Practice</a><h1>MCQ Practice</h1>
  <section class="card">
    <label class="field">Subject<select id="q-sub"><option value="">All active subjects</option>${subs.map(s => `<option value="${s.id}">${s.icon} ${esc(s.name)}</option>`).join('')}</select></label>
    <label class="field">Topic<select id="q-top"><option value="">All topics</option></select></label>
    <label class="field">Difficulty<select id="q-dif"><option value="">Any</option><option value="E">Easy</option><option value="M">Medium</option><option value="H">Hard</option></select></label>
    <label class="field">Questions to include<select id="q-mode">
      <option value="random">Random from all</option><option value="new">Only not yet attempted</option>
      <option value="wrong">Only ones I got wrong last time</option><option value="saved">Only bookmarked</option></select></label>
    <label class="field">Number of questions<select id="q-n"><option>5</option><option selected>10</option><option>20</option><option value="999">All matching</option></select></label>
    <div class="muted sm" id="q-count"></div>
    <div class="row end"><button class="btn primary" data-act="mcq-start">Start practice</button></div>
  </section>`;
}
export function wireMcqSetup() {
  const { $, esc } = C;
  const sub = $('#q-sub'); if (!sub) return;
  const fillTopics = () => {
    const tops = [...new Set(activeMcqs().filter(q => !sub.value || subjOfTopic(q.topic) === sub.value).map(q => q.topic))];
    $('#q-top').innerHTML = '<option value="">All topics</option>' + tops.map(t => `<option value="${t}">${esc(topicInfo(t).title.slice(0, 70))}</option>`).join('');
    count();
  };
  const count = () => { $('#q-count').textContent = `${filterMcqs().length} questions match these choices.`; };
  sub.onchange = fillTopics;
  ['#q-top', '#q-dif', '#q-mode'].forEach(s => ($(s).onchange = count));
  fillTopics();
}
function filterMcqs() {
  const { $ } = C;
  const s = $('#q-sub').value, t = $('#q-top').value, df = $('#q-dif').value, mode = $('#q-mode').value;
  const st = qStats();
  return activeMcqs().filter(q => (!s || subjOfTopic(q.topic) === s) && (!t || q.topic === t) && (!df || q.diff === df) &&
    (mode === 'random' || (mode === 'new' && !st[q.id]) || (mode === 'wrong' && st[q.id] && st[q.id].last === false) || (mode === 'saved' && P.bookmarks[q.id])));
}
function getSession() { try { return JSON.parse(localStorage.getItem(SKEY)); } catch { return null; } }
function setSession(s) { s ? localStorage.setItem(SKEY, JSON.stringify(s)) : localStorage.removeItem(SKEY); }

// Start a test from one or more syllabus topics (topic / weekly / monthly tests).
export function startTopicTest(topics, title) {
  const pool = shuffle(activeMcqs().filter(q => topics.includes(q.topic))).slice(0, 10);
  if (!pool.length) return false;
  setSession(null); startMcq(pool.map(q => q.id), title); location.hash = '#/mcq'; return true;
}
function startMcq(ids, title) {
  if (!ids.length) { C.toast('No questions match. Try different choices.'); return; }
  setSession({ id: C.uid(), title, ids, i: 0, answers: {}, started: Date.now(), finished: false });
  C.render();
}

function viewMcqRun(run) {
  const { esc } = C;
  const q = MCQS.find(x => x.id === run.ids[run.i]);
  if (!q) { setSession(null); return viewMcq(); }
  const a = run.answers[q.id], ti = topicInfo(q.topic);
  const opts = q.opts.map((o, i) => {
    let cls = '';
    if (a != null) cls = i === q.ans ? 'right' : i === a ? 'wrong' : 'dim';
    return `<button class="mcq-opt ${cls}" data-act="mcq-pick" data-i="${i}" ${a != null ? 'disabled' : ''}><span class="ol">${'ABCD'[i]}</span>${esc(o)}</button>`;
  }).join('');
  const done = Object.keys(run.answers).length;
  return `<div class="row between"><a href="#/practice" class="back">← Practice</a><button class="btn ghost sm" data-act="mcq-quit">End session</button></div>
  <div class="row between"><h2>${esc(run.title)}</h2><span class="muted">Question ${run.i + 1} of ${run.ids.length} · answered ${done}</span></div>
  ${`<div class="bar"><span style="width:${(done / run.ids.length) * 100}%;background:var(--accent)"></span></div>`}
  <section class="card">
    <div class="row between"><span class="pill src-ai">${SOURCE_LABEL.ai}</span>
      <button class="btn ghost sm ${P.bookmarks[q.id] ? 'has' : ''}" data-act="bookmark" data-id="${q.id}">${P.bookmarks[q.id] ? '★ Bookmarked' : '☆ Bookmark'}</button></div>
    <div class="muted sm" style="margin:.5rem 0">${esc(ti.title)} · ${DIFF[q.diff]}<br>Syllabus: ${esc(ti.ref)}</div>
    <h3 class="qtext">${esc(q.q)}</h3>
    <div class="mcq-opts">${opts}</div>
    ${a != null ? `<div class="explain ${a === q.ans ? 'ok' : 'bad'}"><b>${a === q.ans ? '✓ Correct' : '✗ Not correct — answer: ' + 'ABCD'[q.ans]}</b><p>${esc(q.exp)}</p>${q.wrong ? `<p class="muted sm"><b>Why the others are wrong:</b> ${esc(q.wrong)}</p>` : ''}
      ${(() => { const c = localStorage.getItem('css-ai-exp-' + q.id); return c ? `<div class="aibox"><span class="pill src-ai">🤖 Detailed explanation by Gemini (AI-generated)</span><pre class="qfull">${esc(c)}</pre></div>` : `<button class="btn ghost sm" data-act="mcq-ai" data-id="${q.id}">🤖 Explain in detail (Gemini)</button>`; })()}</div>` : ''}
  </section>
  <div class="row between">
    <button class="btn ghost" data-act="mcq-nav" data-d="-1" ${run.i === 0 ? 'disabled' : ''}>← Previous</button>
    ${run.i < run.ids.length - 1 ? `<button class="btn primary" data-act="mcq-nav" data-d="1">Next →</button>` : `<button class="btn primary" data-act="mcq-finish">Finish & see score</button>`}
  </div>`;
}

function viewMcqResult(run) {
  const { esc } = C;
  const qs = run.ids.map(id => MCQS.find(q => q.id === id)).filter(Boolean);
  const right = qs.filter(q => run.answers[q.id] === q.ans).length;
  const answered = qs.filter(q => run.answers[q.id] != null).length;
  const pct = qs.length ? Math.round(right / qs.length * 100) : 0;
  const wrong = qs.filter(q => run.answers[q.id] != null && run.answers[q.id] !== q.ans);
  const skipped = qs.length - answered;
  return `<a href="#/practice" class="back">← Practice</a><h1>Result: ${esc(run.title)}</h1>
  <section class="stats">
    <div class="card stat"><b>${right}/${qs.length}</b><span>Score</span><em>${pct}%</em></div>
    <div class="card stat"><b>${wrong.length}</b><span>Wrong</span><em>${skipped} not answered</em></div>
    <div class="card stat"><b>${pct >= C.S.settings.passPct ? 'Passed' : 'Below pass mark'}</b><span>Pass mark ${C.S.settings.passPct}%</span><em>practice result</em></div>
  </section>
  ${wrong.length ? `<section class="card"><h3>Review your mistakes</h3>${wrong.map(q => `<div class="review"><b>${esc(q.q)}</b><div class="sm">Your answer: <span class="bad-t">${esc(q.opts[run.answers[q.id]])}</span> · Correct: <span class="ok-t">${esc(q.opts[q.ans])}</span></div><div class="muted sm">${esc(q.exp)}</div></div>`).join('')}</section>` : ''}
  <div class="row gap">${wrong.length ? `<button class="btn primary" data-act="mcq-retry-wrong">Practice these mistakes again</button>` : ''}<button class="btn ghost" data-act="mcq-new">New practice</button></div>
  <p class="hint">Topics with ${3}+ questions in this session count as a test: studied units become "Test Passed", "Needs Improvement" or "Mastered" (see Revision Center).</p>`;
}

// ---------- Written practice ----------
let WF = { sub: '', type: '', src: '' };
export function viewWritten() {
  const { esc } = C;
  const subs = C.SUBJECTS();
  const pq = pastQuestions();
  let list = [...WRITTEN.filter(q => subs.some(s => s.id === subjOfTopic(q.topic))), ...pq];
  if (WF.sub) list = list.filter(q => (q.subject || subjOfTopic(q.topic)) === WF.sub);
  if (WF.type) list = list.filter(q => (WF.type === 'past' ? q.source === 'pp' : q.type === WF.type || q.kind === WF.type));
  if (WF.src) list = list.filter(q => q.source === WF.src);
  const ans = Object.fromEntries(P.answers.map(a => [a.qid, a]));
  const rows = list.slice(0, 150).map(q => {
    const ti = q.topic ? topicInfo(q.topic) : null;
    const a = ans[q.id];
    return `<div class="wq"><div class="grow"><div class="sm"><span class="pill ${q.source === 'pp' ? 'src-pp' : 'src-ai'}">${SOURCE_LABEL[q.source]}${q.source === 'pp' ? ' · ' + q.year : ''}</span>
      ${q.type ? `<span class="pill">${q.type}</span>` : ''}${q.kind ? `<span class="pill">${q.kind}</span>` : ''}${q.diff ? `<span class="pill">${DIFF[q.diff]}</span>` : ''}</div>
      <div class="wq-t">${esc(q.q.length > 220 ? q.q.slice(0, 220) + '…' : q.q)}</div>
      <div class="muted sm">${ti ? esc(ti.title) + (q.autoLinked ? ' (auto-linked — check)' : '') : 'Topic not linked'}</div></div>
      <div><button class="btn ${a ? 'ghost' : 'primary'} sm" data-act="write" data-id="${q.id}">${a ? (a.status === 'submitted' ? '✓ View' : '✎ Continue') : 'Write'}</button></div></div>`;
  }).join('');
  return `<a href="#/practice" class="back">← Practice</a><h1>Written Practice</h1>
  <section class="card row gap">
    <select id="w-sub" style="width:auto"><option value="">All subjects</option>${subs.map(s => `<option value="${s.id}" ${WF.sub === s.id ? 'selected' : ''}>${s.icon} ${esc(s.short)}</option>`).join('')}</select>
    <select id="w-type" style="width:auto"><option value="">All types</option>${['short', 'long', 'conceptual', 'analytical', 'past'].map(t => `<option value="${t}" ${WF.type === t ? 'selected' : ''}>${t === 'past' ? 'past paper' : t}</option>`).join('')}</select>
    <select id="w-src" style="width:auto"><option value="">All sources</option><option value="ai" ${WF.src === 'ai' ? 'selected' : ''}>AI-generated</option><option value="pp" ${WF.src === 'pp' ? 'selected' : ''}>Past paper (CSPs)</option></select>
  </section>
  <p class="muted sm">${list.length} questions${list.length > 150 ? ' (showing first 150 — use filters)' : ''}.${P.papers.length ? '' : ' Import the past-paper pack on the Past Papers page to add 500+ real past-paper questions.'}</p>
  <div class="wlist">${rows || '<p class="muted">No questions match.</p>'}</div>`;
}
export function wireWritten() {
  const { $ } = C;
  if (!$('#w-sub')) return;
  $('#w-sub').onchange = e => { WF.sub = e.target.value; C.render(); };
  $('#w-type').onchange = e => { WF.type = e.target.value; C.render(); };
  $('#w-src').onchange = e => { WF.src = e.target.value; C.render(); };
}

function findWritten(id) {
  if (id.startsWith('pp-')) return pastQuestions().find(q => q.id === id);
  return WRITTEN.find(q => q.id === id);
}
export function viewWrite(id) {
  const { esc } = C;
  const q = findWritten(id);
  if (!q) return '<p class="muted">Question not found (if it is a past paper, import the pack first).</p>';
  const a = P.answers.find(x => x.qid === id && !x.mockId);
  const ti = q.topic ? topicInfo(q.topic) : null;
  const target = q.type === 'essay' ? '2500–3000 words (as instructed in recent essay papers)' : q.type === 'short' ? 'about 150–250 words' : 'about 600–1000 words';
  return `<a href="#/written" class="back">← Written Practice</a>
  <section class="card">
    <span class="pill ${q.source === 'pp' ? 'src-pp' : 'src-ai'}">${SOURCE_LABEL[q.source]}${q.source === 'pp' ? ` · ${q.year} · Q${esc(q.no)}${q.marks ? ' · ' + esc(q.marks) + ' marks' : ''}` : ''}</span>
    ${q.source === 'pp' && q.flags?.length ? `<div class="flag">⚠ ${q.flags.map(esc).join(' · ')}</div>` : ''}
    <pre class="qfull">${esc(q.q)}</pre>
    <div class="muted sm">${ti ? 'Syllabus: ' + esc(ti.title) + (q.autoLinked ? ' (auto-linked by keywords — please check)' : '') : ''}</div>
    ${q.points ? `<details class="kp"><summary>Show key points (AI-generated guide, not an official FPSC answer)</summary><ul>${q.points.map(p => `<li>${esc(p)}</li>`).join('')}</ul></details>` : ''}
  </section>
  <section class="card">
    <div class="row between"><h3>Your answer</h3><span class="muted sm" id="wc" data-t=" · suggested ${target}">${a ? a.words : 0} words · suggested ${target}</span></div>
    <textarea id="ans" rows="16" placeholder="Write your answer here. Start with an introduction, use headings, give examples, end with a conclusion.">${esc(a?.text || '')}</textarea>
    <div class="row between" style="margin-top:.6rem"><span class="muted sm">${a ? (a.status === 'submitted' ? 'Submitted ' + a.submittedAt : 'Draft saved ' + new Date(a._u || Date.now()).toLocaleString()) : 'Not saved yet'}</span>
    <span class="row gap"><button class="btn ghost" data-act="ans-save" data-id="${id}">Save draft</button><button class="btn primary" data-act="ans-submit" data-id="${id}">Submit answer</button></span></div>
    ${a && a.status === 'submitted' ? `<div class="row end"><a class="btn ghost" href="#/evaluate/${a.id}">Evaluate this answer →</a></div>` : ''}
  </section>`;
}
export function wireWrite() {
  const { $ } = C;
  const t = $('#ans'); if (!t) return;
  const wc = $('#wc');
  t.oninput = () => { wc.textContent = words(t.value) + ' words' + wc.dataset.t; };
}

async function saveAnswer(id, submit) {
  const { $, db } = C;
  const q = findWritten(id); const text = $('#ans').value;
  if (submit && words(text) < 20) { C.toast('Write at least 20 words before submitting.'); return; }
  const prev = P.answers.find(x => x.qid === id && !x.mockId);
  const rec = {
    ...(prev || { id: C.uid(), qid: id, created: C.today() }),
    source: q.source, subject: q.subject || subjOfTopic(q.topic), topic: q.topic || null,
    question: q.q.slice(0, 4000), year: q.year || null, text, words: words(text),
    status: submit ? 'submitted' : (prev?.status === 'submitted' ? 'submitted' : 'draft'),
    submittedAt: submit ? C.today() : prev?.submittedAt || null,
  };
  const saved = await db.put('answers', rec);
  P.answers = [...P.answers.filter(x => x.id !== saved.id), saved];
  C.Sync.scheduleSync(); C.toast(submit ? 'Answer submitted ✓' : 'Draft saved'); C.render();
}

export function viewAnswers() {
  const { esc } = C;
  const list = [...P.answers].sort((a, b) => (b._u || 0) - (a._u || 0));
  return `<a href="#/practice" class="back">← Practice</a><h1>My Answers</h1>
  ${list.map(a => `<div class="wq"><div class="grow"><div class="sm"><span class="pill ${a.source === 'pp' ? 'src-pp' : 'src-ai'}">${SOURCE_LABEL[a.source]}${a.year ? ' · ' + a.year : ''}</span> <span class="pill ${a.status === 'submitted' ? 'st-done' : ''}">${a.status}</span> <span class="muted">${a.words} words</span></div>
    <div class="wq-t">${esc(a.question.slice(0, 180))}${a.question.length > 180 ? '…' : ''}</div></div>
    <span class="row gap"><span class="muted sm">${(a.evals || []).length ? (a.evals.slice(-1)[0].kind === 'self' ? 'Self: ' : 'AI-est.: ') + a.evals.slice(-1)[0].marks + '/' + a.evals.slice(-1)[0].outOf : ''}</span>${a.status === 'submitted' ? `<a class="btn primary sm" href="#/evaluate/${a.id}">Evaluate</a>` : ''}${a.mockId ? '' : `<button class="btn ghost sm" data-act="write" data-id="${a.qid}">Open</button>`}</span></div>`).join('') || '<p class="muted">No answers yet. Go to Written Practice to start.</p>'}`;
}

// ---------- Past papers ----------
let PF = { sub: '' };
export function viewPapers(arg) {
  const { esc } = C;
  if (!P.papers.length) return `<a href="#/practice" class="back">← Practice</a><h1>Past Papers</h1>
    <section class="card note"><h3>Import your past-paper pack</h3>
    <p>Your past papers were extracted from your CSPs compilation PDF into a private file: <b>css-past-papers-CSPs.json</b>. It is not published on GitHub (the PDF is a coaching institute's compilation). Import it once on any device — it then syncs privately through your account.</p>
    <label class="btn primary">⬆ Import past-paper pack<input type="file" id="pp-imp" accept=".json" hidden></label></section>`;
  if (arg) {
    const p = P.papers.find(x => x.id === arg);
    if (!p) return '<p>Paper not found.</p>';
    return `<a href="#/papers" class="back">← Past Papers</a><h1>${esc(subjName(p.subject))} — ${p.year}</h1>
    <div class="muted sm">${SOURCE_LABEL.pp} · PDF pages ${p.pages}${p.compilationLabel !== p.year ? ` · compilation label: ${p.compilationLabel}` : ''}</div>
    ${p.flags.length ? `<div class="flag">⚠ Needs manual check: ${p.flags.map(esc).join(' · ')}</div>` : ''}
    ${p.questions.map((q, i) => `<section class="card"><div class="row between"><b>Q${esc(q.no)}${q.marks ? ` · ${esc(q.marks)} marks` : ''}</b><button class="btn ghost sm" data-act="write" data-id="pp-${p.id}-${i}">✍ Write answer</button></div>
      <pre class="qfull">${esc(q.text)}</pre><div class="muted sm">${q.topicId ? 'Syllabus: ' + esc(topicInfo(q.topicId).title) + (q.autoLinked ? ' (auto-linked — check)' : '') : 'Topic not linked'}</div></section>`).join('')}
    <p class="hint">Wording is as extracted from the PDF text (spelling errors in the compilation are kept). Compare with the original PDF if something looks wrong.</p>`;
  }
  const subs = [...new Set(P.papers.map(p => p.subject))];
  const shown = P.papers.filter(p => !PF.sub || p.subject === PF.sub);
  return `<a href="#/practice" class="back">← Practice</a><h1>Past Papers</h1>
  <p class="muted">${SOURCE_LABEL.pp}: ${P.papers.length} papers, ${pastQuestions().length} questions. Year = the year printed on the paper; mismatches with the compilation's labels are flagged ⚠. There are no Computer Science past papers in your files, so none are shown.</p>
  <section class="card row gap"><select id="pp-sub" style="width:auto"><option value="">All subjects</option>${subs.map(s => `<option value="${s}" ${PF.sub === s ? 'selected' : ''}>${esc(subjName(s))}</option>`).join('')}</select></section>
  <div class="grid">${shown.map(p => `<a class="card paper" href="#/papers/${p.id}"><b>${esc(subjName(p.subject))}</b><span class="yr">${p.year}</span><span class="muted sm">${p.questions.length} questions${p.flags.length ? ' · ⚠ check' : ''}</span></a>`).join('')}</div>`;
}
const subjName = id => C.SUBJ()[id]?.name || id;
export function wirePapers() {
  const { $ } = C;
  const imp = $('#pp-imp'); if (imp) imp.onchange = importPapers;
  const s = $('#pp-sub'); if (s) s.onchange = e => { PF.sub = e.target.value; C.render(); };
}
async function importPapers(e) {
  const f = e.target.files[0]; if (!f) return;
  try {
    const data = JSON.parse(await f.text());
    if (data.app !== 'css-prep-papers' || !Array.isArray(data.papers)) throw new Error('This is not the CSS Prep past-paper pack');
    for (const p of data.papers) {
      const cur = await C.db.get('papers', p.id);
      if (!cur) await C.db.put('papers', p);
    }
    await loadPractice(); C.Sync.scheduleSync(); C.toast(`Imported ${data.papers.length} past papers ✓`); C.render();
  } catch (err) { C.toast('⚠ ' + err.message); }
}

// ---------- actions ----------
export async function practiceAction(act, el) {
  const { $, db } = C;
  const run = getSession();
  if (act === 'mcq-start') {
    let qs = shuffle(filterMcqs()); const n = +$('#q-n').value; qs = qs.slice(0, n);
    const s = $('#q-sub').value; const t = $('#q-top').value;
    startMcq(qs.map(q => q.id), t ? topicInfo(t).title : s ? subjName(s) : 'Mixed practice');
    return true;
  }
  if (act === 'mcq-pick' && run) {
    const qid = run.ids[run.i], q = MCQS.find(x => x.id === qid), i = +el.dataset.i;
    if (run.answers[qid] != null) return true;
    run.answers[qid] = i; setSession(run);
    const rec = await db.put('attempts', { id: C.uid(), qid, topic: q.topic, subject: subjOfTopic(q.topic), chosen: i, correct: i === q.ans, date: C.today(), ts: Date.now(), sessionId: run.id, mode: 'practice' });
    P.attempts.push(rec); C.Sync.scheduleSync(); C.render(); return true;
  }
  if (act === 'mcq-nav' && run) { run.i = Math.max(0, Math.min(run.ids.length - 1, run.i + +el.dataset.d)); setSession(run); C.render(); window.scrollTo(0, 0); return true; }
  if (act === 'mcq-finish' || act === 'mcq-quit') {
    if (!run) return true;
    const answered = Object.keys(run.answers).length;
    if (act === 'mcq-quit' && answered === 0) { setSession(null); C.render(); return true; }
    if (answered < run.ids.length && !confirm(`${run.ids.length - answered} question(s) not answered. Finish anyway?`)) return true;
    run.finished = true; setSession(run);
    const qs = run.ids.map(id => MCQS.find(q => q.id === id)).filter(Boolean);
    const score = qs.filter(q => run.answers[q.id] === q.ans).length;
    const r = await db.put('mocks', { id: run.id, kind: 'practice', title: run.title, date: C.today(), ts: Date.now(), total: qs.length, answered, score, pct: Math.round(score / qs.length * 100), topics: [...new Set(qs.map(q => q.topic))] });
    P.practice.unshift(r); P.mocksAll.push(r); C.Sync.scheduleSync(); C.render(); return true;
  }
  if (act === 'mcq-new') { setSession(null); C.render(); return true; }
  if (act === 'mcq-retry-wrong' && run) {
    const wrong = run.ids.filter(id => { const q = MCQS.find(x => x.id === id); return run.answers[id] != null && run.answers[id] !== q.ans; });
    startMcq(shuffle(wrong), 'Mistakes: ' + run.title); return true;
  }
  if (act === 'bookmark') {
    const id = el.dataset.id, on = !P.bookmarks[id];
    await db.put('bookmarks', { id, on });
    if (on) P.bookmarks[id] = true; else delete P.bookmarks[id];
    C.Sync.scheduleSync(); C.render(); return true;
  }
  if (act === 'mcq-ai') {
    const q = MCQS.find(x => x.id === el.dataset.id);
    el.disabled = true; el.textContent = '🤖 Asking Gemini…';
    try {
      const txt = await askAI(`${AI_RULES}
Explain this multiple-choice question in detail for a CSS student.
Question: ${q.q}
Options: ${q.opts.map((o, i) => 'ABCD'[i] + ') ' + o).join('; ')}
Correct answer: ${'ABCD'[q.ans]}) ${q.opts[q.ans]}
Give: 1) why the correct answer is right (the concept, simply), 2) why EACH other option is wrong, 3) a memory tip, 4) one related fact that is often asked, 5) a 1–2 line Roman Urdu summary. If you believe the marked answer is wrong, say so clearly. Plain text, short headings, no markdown tables.`);
      localStorage.setItem('css-ai-exp-' + q.id, txt);
    } catch (e) { C.toast('⚠ ' + e.message); }
    C.render(); return true;
  }
  if (act === 'write') { location.hash = '#/write/' + el.dataset.id; return true; }
  if (act === 'ans-save') { await saveAnswer(el.dataset.id, false); return true; }
  if (act === 'ans-submit') { await saveAnswer(el.dataset.id, true); return true; }
  return false;
}
