import { GROUPS, groupsOf, relatedOf } from './groups.js?v=41';
import { COMPULSORY, OPTIONAL, OPTIONAL_GROUPS, OPTIONAL_SYLLABI, EXAM_NOTES, SOURCE, buildUnits, activeSubjects } from './data.js?v=41';
import { db, requestPersistence, STORES } from './db.js?v=41';
import * as L from './logic.js?v=41';
import * as Sync from './sync.js?v=41';
import * as PR from './practice.js?v=41';
import * as MK from './mock.js?v=41';
import * as RV from './revision.js?v=41';
import * as EN from './english.js?v=41';
import * as LBY from './library.js?v=41';
import * as CHAT from './chat.js?v=41';
import * as FEED from './feed.js?v=41';
import * as P from './plan.js?v=41';
import { MCQS as QB_MCQS } from './qbank.js?v=41';
import { ai, detectModel } from './ai.js?v=41';

// ======================= state =======================
// Active subjects = 6 compulsory + finalized optionals (rebuilt when settings change)
let SUBJECTS = COMPULSORY, UNITS = [], UNIT = {}, SUBJ = {};
function refreshSubjects() {
  SUBJECTS = activeSubjects(S.settings?.finalized || []);
  UNITS = buildUnits(SUBJECTS);
  UNIT = Object.fromEntries(UNITS.map(u => [u.id, u]));
  SUBJ = Object.fromEntries(SUBJECTS.map(s => [s.id, s]));
}
const S = { settings: null, prog: {}, sessions: [], plans: {}, notes: {} };
const today = () => L.ymd();
const $ = (q, el = document) => el.querySelector(q);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
const fmtMin = m => { m = Math.round(m); const h = Math.floor(m / 60); return h ? `${h}h ${m % 60}m` : `${m}m`; };

async function loadAll() {
  const saved = (await db.get('meta', 'settings')) || {};
  S.settings = { ...L.DEFAULT_SETTINGS, ...saved, hours: { ...L.DEFAULT_SETTINGS.hours, ...(saved.hours || {}) } };
  refreshSubjects();
  S.prog = Object.fromEntries((await db.all('progress')).map(p => [p.id, p]));
  S.sessions = await db.all('sessions');
  S.plans = Object.fromEntries((await db.all('plans')).map(p => [p.id, p]));
  S.notes = Object.fromEntries((await db.all('notes')).map(n => [n.id, n]));
}

async function ensureSetup() {
  if (!S.settings.startDate) {
    S.settings.startDate = today();
    await db.put('meta', S.settings);
  }
  // One-time Stage 2 (M1) upgrade: the user finalized Computer Science (code 13)
  // on 14 Dec 2026 and chose the full per-subject schedule. Runs once only.
  if (!S.settings.m1) {
    S.settings.m1 = true;
    if (!S.settings.finalized.includes(13)) S.settings.finalized = [...S.settings.finalized, 13];
    S.settings = await db.put('meta', S.settings);
    refreshSubjects();
    // Rebuild only TODAY's plan if nothing in it is done yet (history untouched)
    const tp = S.plans[today()];
    if (tp && !tp.tasks.some(x => x.done)) { delete S.plans[today()]; }
  }
  // Days between start and yesterday with no plan count as missed days (0% done)
  const t = today();
  for (let d = S.settings.startDate; d < t; d = L.addDays(d, 1)) {
    if (!S.plans[d]) { const p = L.missedPlan(d, S.settings, SUBJECTS); S.plans[d] = await db.put('plans', p); }
  }
  // v4 (Mentor): revision now happens inside each subject's time; rebuild today once.
  if (!S.settings.m4) {
    S.settings.m4 = true; S.settings.revisionMin = 0;
    S.settings = await db.put('meta', S.settings);
    const tp = S.plans[t];
    if (tp && tp.v !== 2 && !tp.tasks.some(x => x.done)) delete S.plans[t];
  }
  if (!S.plans[t] || (S.plans[t].missed && !S.plans[t].tasks.length)) {
    const p = P.buildPlan2(t, S.settings, UNITS, S.prog, S.sessions, SUBJECTS);
    S.plans[t] = await db.put('plans', p);
  }
}

// ======================= timer =======================
const TKEY = 'css-timer';
const timer = {
  get() { try { return JSON.parse(localStorage.getItem(TKEY)); } catch { return null; } },
  set(v) { v ? localStorage.setItem(TKEY, JSON.stringify(v)) : localStorage.removeItem(TKEY); renderTimerBar(); },
  elapsed(t) { if (!t) return 0; return t.acc + (t.running ? Date.now() - t.start : 0); },
};
function startTimer(info) {
  const cur = timer.get();
  if (cur && !confirm(`A timer is already running for "${cur.title}". Stop it and start this one? (Its time will not be saved.)`)) return;
  timer.set({ ...info, start: Date.now(), acc: 0, running: true });
  toast('⏱️ Timer started — focus!');
}
function renderTimerBar() {
  const t = timer.get(), bar = $('#timerbar');
  if (!t) { bar.hidden = true; return; }
  bar.hidden = false;
  const s = Math.floor(timer.elapsed(t) / 1000);
  const hh = String(Math.floor(s / 3600)).padStart(2, '0'), mm = String(Math.floor(s / 60) % 60).padStart(2, '0'), ss = String(s % 60).padStart(2, '0');
  bar.innerHTML = `<div class="tb-info"><span class="dot ${t.running ? 'live' : ''}"></span><div><div class="tb-title">${esc(t.title)}</div><div class="tb-time">${hh}:${mm}:${ss}</div></div></div>
    <div class="tb-btns"><button class="btn ghost sm" data-act="timer-toggle">${t.running ? '⏸ Pause' : '▶ Resume'}</button>
    <button class="btn primary sm" data-act="timer-stop">■ Finish</button>
    <button class="btn ghost sm" data-act="timer-cancel" title="Discard">✕</button></div>`;
}
setInterval(() => { if (timer.get()?.running) { const el = $('.tb-time'); if (el) renderTimerBar(); } }, 1000);

// ======================= completing work =======================
async function completeWork({ taskId, unitId, subject, kind, title, minutes, finishedUnit }) {
  const t = today();
  minutes = Math.max(1, Math.round(minutes));
  const sess = await db.put('sessions', { id: uid(), date: t, minutes, subject: subject || null, unitId: unitId || null, kind, taskId: taskId || null, title });
  S.sessions.push(sess);
  let xpMsg = '';

  if (taskId) {
    const plan = S.plans[taskId.slice(0, 10)];
    const task = plan?.tasks.find(x => x.id === taskId);
    if (task) { task.done = true; task.doneMinutes = (task.doneMinutes || 0) + minutes; S.plans[plan.id] = await db.put('plans', plan); }
  }
  if (unitId) {
    const p = { id: unitId, status: 'not', minutes: 0, revStage: 0, ...(S.prog[unitId] || {}) };
    p.minutes = (p.minutes || 0) + minutes;
    if (kind === 'revision') {
      p.revStage = (p.revStage || 0) + 1;
      p.lastRev = t;
      p.nextRev = L.addDays(t, L.REV_GAPS[Math.min(p.revStage, L.REV_GAPS.length - 1)]);
      xpMsg = ' · next revision ' + p.nextRev;
    } else {
      if (p.status === 'not') p.status = 'learning';
      if (finishedUnit) { p.status = 'done'; p.completedAt = t; p.revStage = 0; p.testTs = Date.now(); p.nextRev = L.addDays(t, L.REV_GAPS[0]); xpMsg = ' · topic marked Practiced'; celebrate(); }
    }
    S.prog[unitId] = await db.put('progress', p);
  }
  toast(`Saved ${fmtMin(minutes)}${xpMsg}`);
  Sync.scheduleSync();
  render();
}

function openFinishDialog(info, minutesDefault, fromTimer, finishDefault = false) {
  const u = info.unitId ? UNIT[info.unitId] : null;
  const canFinishUnit = u && info.kind !== 'revision';
  modal(`<h3>Save study time</h3>
    <p class="muted">${esc(info.title)}</p>
    <label class="field">Minutes actually studied
      <input type="number" id="f-min" min="1" max="600" value="${Math.max(1, Math.round(minutesDefault))}"></label>
    ${fromTimer ? '' : '<p class="hint">Enter only the real time you studied (breaks not included).</p>'}
    ${canFinishUnit ? `<label class="check"><input type="checkbox" id="f-fin" ${finishDefault ? 'checked' : ''}> I have completed the learning and practice for this topic (it becomes <b>Practiced</b>, revision is scheduled, and a topic test unlocks <b>Completed</b>)</label>` : ''}
    ${info.kind === 'revision' ? '<p class="hint">Next revision will be scheduled automatically (1 → 3 → 7 → 21 → 45 days).</p>' : ''}
    <div class="row end"><button class="btn ghost" data-act="modal-close">Cancel</button><button class="btn primary" id="f-save">Save</button></div>`);
  $('#f-save').onclick = async () => {
    const m = +$('#f-min').value;
    if (!(m >= 1)) { toast('Enter minutes (1 or more)'); return; }
    const fin = $('#f-fin')?.checked || false;
    closeModal();
    if (fromTimer) timer.set(null);
    await completeWork({ ...info, minutes: m, finishedUnit: fin });
  };
}

// ======================= UI helpers =======================
function toast(msg) {
  const el = document.createElement('div'); el.className = 'toast'; el.textContent = msg;
  $('#toasts').appendChild(el); setTimeout(() => el.classList.add('out'), 2600); setTimeout(() => el.remove(), 3100);
}
function modal(html) { $('#modal-body').innerHTML = html; $('#modal').hidden = false; }
function closeModal() { $('#modal').hidden = true; $('#modal-body').innerHTML = ''; }
function celebrate() {
  const box = $('#confetti'); box.innerHTML = '';
  const colors = ['#0F9D8A', '#16A34A', '#F59E0B', '#f472b6', '#2563EB'];
  for (let i = 0; i < 60; i++) {
    const c = document.createElement('i');
    c.style.left = Math.random() * 100 + 'vw'; c.style.background = colors[i % 5];
    c.style.animationDelay = Math.random() * 0.4 + 's'; c.style.transform = `rotate(${Math.random() * 360}deg)`;
    box.appendChild(c);
  }
  setTimeout(() => (box.innerHTML = ''), 2600);
}
function ring(p, label, sub, color = 'var(--accent)') {
  const r = 34, c = 2 * Math.PI * r, off = c * (1 - Math.min(100, p) / 100);
  return `<div class="ring"><svg viewBox="0 0 80 80"><circle cx="40" cy="40" r="${r}" class="ring-bg"/>
    <circle cx="40" cy="40" r="${r}" class="ring-fg" style="stroke:${color};stroke-dasharray:${c};stroke-dashoffset:${off}"/></svg>
    <div class="ring-txt"><b>${p}%</b></div><div class="ring-lbl">${label}</div>${sub ? `<div class="ring-sub">${sub}</div>` : ''}</div>`;
}
const bar = (p, color) => `<div class="bar"><span style="width:${Math.min(100, p)}%;background:${color || 'var(--accent)'}"></span></div>`;
const statusPill = st => `<span class="pill st-${st}">${L.STATUS[st]}</span>`;

// ======================= computed =======================
function computed() {
  const t = today();
  const plans = Object.values(S.plans);
  const day = L.periodPct(plans, t, t);
  const week = L.periodPct(plans, L.weekStart(t), t);
  const month = L.periodPct(plans, L.monthStart(t), t);
  const comp = L.syllabusCompletion(UNITS, S.prog);
  const target = L.plannedSyllabusPct(S.settings, t);
  const streak = L.streaks(S.sessions, t, S.settings.streakMin);
  const xp = L.xpOf(S.sessions, S.prog);
  const lvl = L.levelOf(xp);
  const totalMin = S.sessions.reduce((a, s) => a + s.minutes, 0);
  return { t, plans, day, week, month, comp, target, streak, xp, lvl, totalMin };
}

// ======================= views =======================
const views = {};
views.practice = () => PR.viewPractice();
views.mcq = () => PR.viewMcq();
views.written = () => PR.viewWritten();
views.write = id => PR.viewWrite(id);
views.answers = () => PR.viewAnswers();
views.papers = id => PR.viewPapers(id);
views.mock = () => MK.viewMock();
views.mockresult = id => MK.viewMockResult(id);
views.evaluate = id => MK.viewEvaluate(id);
views.revision = () => RV.viewRevision();
views.analytics = () => RV.viewAnalytics();
views.vocab = () => EN.viewVocab();
views.vocabpractice = () => EN.viewVocabPractice();
views.news = () => EN.viewNews();
views.library = () => LBY.viewLibrary();
views.feed = () => FEED.viewFeed();
const PRACTICE_VIEWS = ['practice', 'mcq', 'written', 'write', 'answers', 'papers', 'mock', 'mockresult', 'evaluate', 'revision', 'analytics', 'vocab', 'vocabpractice', 'news', 'library'];
const OPEN = new Set(); // topics the user has expanded (kept open across re-renders)
document.addEventListener('toggle', e => { const d = e.target; if (d.dataset && d.dataset.topic) d.open ? OPEN.add(d.dataset.topic) : OPEN.delete(d.dataset.topic); }, true);

// ---------- Today (mentor) ----------
const TOPEN = new Set();
function guideCtx() {
  return {
    pastQs: tp => PR.P.papers.flatMap(p => p.questions.map((q, i) => ({ q, i, p }))).filter(x => x.q.topicId === tp).map(x => ({ label: `${SUBJ[x.p.subject]?.short || x.p.subject} ${x.p.year} Q${x.q.no}`, id: `pp-${x.p.id}-${x.i}` })),
    mcqCount: tp => QB_MCQS.filter(q => q.topic === tp).length,
    libFor: tp => LBY.LB.items.filter(f => f.type === 'file' && f.topic === tp),
    essaySessions: S.sessions.filter(x => x.subject === 'ESSAY').length,
  };
}
function taskCard(tk, gctx) {
  const s = tk.subject ? SUBJ[tk.subject] : null, u = tk.unitId ? UNIT[tk.unitId] : null;
  const running = timer.get(), isRun = running && running.taskId === tk.id;
  const head = `<div class="tk-h" data-act="tk-toggle" data-id="${tk.id}"><span class="tk-dot" style="background:${s ? s.color : '#A8A29E'}"></span>
    <div class="grow"><div class="tk-s">${s ? esc(s.name) : { news: 'Daily reading', vocab: 'English', review: 'Review', revision: 'Revision' }[tk.kind] || ''}${u ? ' · ' + esc(u.topicRef) : ''}</div>
    <div class="tk-n">${esc(tk.title)}</div></div>
    <span class="tk-d">${tk.done ? '✓ ' + fmtMin(tk.doneMinutes) : isRun ? '● running' : fmtMin(tk.planned)}</span><span class="tk-chev">›</span></div>`;
  if (!TOPEN.has(tk.id)) return `<div class="tk ${tk.done ? 'done' : ''}">${head}</div>`;
  let body;
  if (tk.kind === 'news' || tk.kind === 'vocab') {
    body = `<p class="tk-p">${tk.kind === 'news' ? 'Read today\'s items in Daily Resources and write short notes (facts, source, date).' : 'Practise the words that are due, then add new ones from your reading.'}</p>
      <div class="tk-btns"><a class="btn" href="#/${tk.kind === 'news' ? 'resources' : 'english'}">Open</a>${tk.done ? '' : `<button class="btn p" data-act="task-start" data-id="${tk.id}">▶ Start</button><button class="btn" data-act="task-done" data-id="${tk.id}">✓ Done</button>`}</div>`;
  } else {
    const g = s ? P.guide(tk, u, s, gctx) : { learn: tk.title, why: '', steps: [], resources: [], practice: '', done: '' };
    const steps = g.steps.map((x, i) => `<li class="${x.brk ? 'brk' : ''}"><label><input type="checkbox" data-act="tk-step" data-id="${tk.id}" data-i="${i}" ${tk.steps?.[i] ? 'checked' : ''}>${esc(x.t)} <span class="muted">(${x.m} min${x.brk ? ', not counted' : ''})</span></label></li>`).join('');
    const res = g.resources.map(r => `<button class="res" data-act="res-open" data-kind="${r.kind}" data-id="${r.id}">${r.kind === 'lib' ? '📗' : '📄'} ${esc(r.label)}${r.kind === 'pp' ? ' <span class="tag">Past paper · CSPs</span>' : ''}</button>`).join('');
    const testable = tk.kind === 'weeklytest' || tk.kind === 'monthlytest' || (u && gctx.mcqCount(u.topicId));
    body = `<div class="tk-sec"><h4>What you need to learn</h4><p>${esc(g.learn)}</p></div>
      ${g.why ? `<div class="tk-sec"><h4>Why it matters</h4><p>${esc(g.why)} <span class="tag off">Official FPSC syllabus</span></p></div>` : ''}
      ${steps ? `<div class="tk-sec"><h4>How to prepare</h4><ol class="tk-steps">${steps}</ol></div>` : ''}
      <div class="tk-sec"><h4>Resources</h4>${res || '<p class="muted sm">No linked material yet. Link a library file to this topic (My Library → ✎), or ask the Mentor.</p>'}
        <button class="res" data-act="chat-open">💬 Ask the Mentor to explain this topic</button></div>
      ${g.practice ? `<div class="tk-sec"><h4>Practice</h4><p>${esc(g.practice)}</p></div>` : ''}
      ${g.done ? `<div class="tk-sec"><h4>Done when</h4><p>${esc(g.done)}</p></div>` : ''}
      <div class="tk-btns">${tk.done ? `<button class="btn" data-act="task-more" data-id="${tk.id}">＋ Add time</button>` : isRun ? '<span class="tag op">Timer running</span>' : `<button class="btn p" data-act="task-start" data-id="${tk.id}">▶ Start study</button>`}
        ${tk.done ? '' : `<button class="btn" data-act="task-complete" data-id="${tk.id}">✓ Mark complete</button>`}
        ${testable ? `<button class="btn" data-act="task-test" data-id="${tk.id}">📝 ${tk.kind === 'monthlytest' ? 'Start monthly test' : tk.kind === 'weeklytest' ? 'Start weekly test' : 'Topic test'}</button>` : ''}
        ${u ? `<button class="btn" data-act="note" data-id="${u.id}">📝 Notes</button>` : ''}
        ${tk.done ? '' : `<button class="btn ghost-x" data-act="task-edit" data-id="${tk.id}" title="Change time or remove">⋯</button>`}</div>`;
  }
  return `<div class="tk open ${tk.done ? 'done' : ''}">${head}<div class="tk-b">${body}</div></div>`;
}

views.today = () => {
  const t = today(), plan = S.plans[t];
  const hr = new Date().getHours();
  const greet = hr < 12 ? 'Good morning' : hr < 17 ? 'Good afternoon' : 'Good evening';
  const name = S.settings.name ? `, ${esc(S.settings.name)}` : '';
  const comp = plan.tasks.filter(x => ['learn', 'practice', 'weeklytest', 'monthlytest'].includes(x.kind) && x.subject && !SUBJ[x.subject]?.optional);
  const compPlanned = comp.reduce((a, x) => a + x.planned, 0);
  const cs = plan.tasks.filter(x => x.subject && SUBJ[x.subject]?.optional).reduce((a, x) => a + x.planned, 0);
  const studied = L.dailyMinutes(S.sessions)[t] || 0;
  const left = plan.tasks.filter(x => !x.done).length;
  const rm = P.roadmap(S.settings, UNITS, S.prog, t);
  const behind = Object.values(rm).filter(r => r.status === 'behind').length;
  const dayNo = L.daysBetween(S.settings.startDate, t) + 1;
  const typeMsg = plan.type === 'weekly' ? 'Sunday: weekly review and tests for every subject.' : plan.type === 'monthly' ? 'Last day of the month: monthly test for every subject.' : '';
  const gctx = guideCtx();
  if (!TOPEN.size) { const first = plan.tasks.find(x => !x.done); if (first) TOPEN.add(first.id); }
  const due = UNITS.filter(u => ['due', 'improve'].includes(L.effectiveStatus(S.prog[u.id], t)));
  const { today: feedToday } = FEED.todayItems();
  const y = L.addDays(t, -1), yPlan = S.plans[y];
  const missed = yPlan && !yPlan.missed ? yPlan.tasks.filter(x => !x.done && x.unitId).length : 0;
  return `<div class="wrap">
  <h1>${greet}${name}.</h1>
  <p class="sub">Your study plan for today is ready. Day ${dayNo} of ${P.TARGET_DAYS} · ${behind ? `<a href="#/plan" class="warn-t">${behind} subject(s) behind schedule</a>` : '<span class="ok-t">on schedule</span>'}${typeMsg ? ' · ' + typeMsg : ''}</p>
  <div class="tgt">
    <div><b>${fmtMin(compPlanned)}</b><span>compulsory target</span></div>
    ${cs ? `<div><b>${fmtMin(cs)}</b><span>Computer Science</span></div>` : ''}
    <div><b>${fmtMin(studied)}</b><span>studied today</span></div>
    <div><b>${left}</b><span>tasks left</span></div>
  </div>
  ${missed ? `<p class="info">Yesterday ${missed} topic(s) were not finished. They continue today — nothing was added on top.</p>` : ''}
  <div class="lbl">TODAY'S TASKS</div>
  ${plan.tasks.map(tk => taskCard(tk, gctx)).join('')}
  <div class="row gap" style="margin-top:8px"><button class="btn" data-act="log-open">＋ Log other study</button><a class="btn" href="#/plan">📅 My CSS plan</a></div>
  ${due.length ? `<div class="lbl">DUE FOR REVISION</div>${due.slice(0, 5).map(u => `<div class="mini"><span class="grow">${esc(SUBJ[u.subject].short)} — ${esc(u.title)}</span><span class="tag ${S.prog[u.id].status === 'improve' ? 'op' : ''}">${S.prog[u.id].status === 'improve' ? 'weak in test' : 'revision ' + ((S.prog[u.id].revStage || 0) + 1)}</span><button class="btn sm" data-act="rev-log" data-id="${u.id}">Revise</button></div>`).join('')}${due.length > 5 ? `<a class="more" href="#/revision">All ${due.length} revisions →</a>` : ''}` : ''}
  <div class="lbl">TODAY'S READING</div>
  ${feedToday.length ? FEED.feedCard() : `<a class="mini link" href="#/resources">＋ Add today's reading (newspaper link, book chapter, note or word)</a>`}
  </div>`;
};

// ---------- My CSS plan (roadmap) ----------
views.plan = () => {
  const t = today(), st = S.settings, rm = P.roadmap(st, UNITS, S.prog, t), end = P.targetEnd(st);
  const weeks = P.forwardSchedule(st, UNITS, S.prog, t);
  const wkList = Object.keys(weeks).sort();
  const lab = { ahead: ['Ahead', 'ok'], on: ['On schedule', 'ok'], behind: ['Behind', 'warn'] };
  const rows = SUBJECTS.map(s => { const r = rm[s.id]; if (!r) return ''; const [l, c] = lab[r.status];
    return `<div class="pl-row"><span class="tk-dot" style="background:${s.color}"></span><div class="grow"><b>${esc(s.name)}</b><div class="bar2"><i style="width:${Math.min(100, r.actualPct)}%"></i><em style="left:${Math.min(100, r.expectedPct)}%"></em></div>
      <div class="muted sm">${r.actualPct.toFixed(0)}% done · should be ${r.expectedPct.toFixed(0)}% by today · goal ${r.goalPct}% by ${s.optional ? r.end + ' (100% by ' + r.csEnd + ')' : r.end}</div>
      ${r.recovery ? `<div class="info sm">${esc(r.recovery)}</div>` : ''}</div><span class="tag ${c === 'warn' ? 'op' : 'okt'}">${l}${r.status !== 'on' && r.daysOff ? ` · ~${r.daysOff}d` : ''}</span></div>`; }).join('');
  const thisWk = L.weekStart(t);
  const doneThisWeek = UNITS.filter(u => S.prog[u.id]?.completedAt >= thisWk);
  const wk = wkList.slice(0, 26).map((w, i) => { const subs = weeks[w];
    const n = Object.values(subs).reduce((a, x) => a + x.length, 0);
    return `<details class="wk" ${i === 0 ? 'open' : ''}><summary><b>${w === thisWk ? 'This week' : 'Week of ' + w}</b><span class="muted sm">${n} topic(s) to finish</span></summary>
      ${Object.entries(subs).map(([sid, us]) => `<div class="wk-s"><span class="tk-dot" style="background:${SUBJ[sid].color}"></span><b>${esc(SUBJ[sid].short)}:</b> ${us.map(u => esc(u.title.length > 70 ? u.title.slice(0, 70) + '…' : u.title)).join(' · ')}</div>`).join('')}</details>`; }).join('');
  return `<div class="wrap"><h1>My CSS plan</h1>
  <p class="sub">Target: all 6 compulsory subjects 100% and Computer Science ${P.CS_MAIN_PCT}% by <b>${end}</b> (day ${P.TARGET_DAYS}); Computer Science 100% one month later. Start: ${st.startDate}.</p>
  <div class="lbl">WHERE YOU STAND</div>${rows}
  <p class="muted sm">Bar = done; line = where you should be today. Estimates use study-hour guesses per topic (not FPSC data).</p>
  <div class="lbl">TEST SCHEDULE</div>
  <div class="mini"><span class="grow">📝 Topic test</span><span class="muted sm">after finishing each topic (pass mark ${st.passPct}% → Completed)</span></div>
  <div class="mini"><span class="grow">🗓️ Weekly review + test</span><span class="muted sm">every Sunday, inside each subject's daily time</span></div>
  <div class="mini"><span class="grow">📆 Monthly test</span><span class="muted sm">last day of each month, inside each subject's daily time</span></div>
  <div class="lbl">WEEK BY WEEK <span class="muted sm">(recalculated daily — missed days move the plan, they never pile up)</span></div>
  ${doneThisWeek.length ? `<p class="ok-t sm">Finished this week: ${doneThisWeek.length} topic(s).</p>` : ''}
  ${wk || '<p class="muted">Everything is finished. 🎉</p>'}</div>`;
};

// ---------- My Subjects ----------
views.syllabus = () => {
  const comp = L.syllabusCompletion(UNITS, S.prog);
  return `<div class="wrap"><h1>My Subjects</h1><p class="sub">Official FPSC syllabus (CE-2016). Progress counts only practiced and completed topics.</p>
  <div class="sgrid">${SUBJECTS.map(s => { const b = comp.by[s.id]; return `<a class="sc" href="#/subject/${s.id}"><div class="row between"><b>${s.icon} ${esc(s.name)}</b>${s.optional ? '<span class="tag">optional</span>' : ''}</div><div class="bar2"><i style="width:${b.pct}%;background:${s.color}"></i></div><span class="muted sm">${b.done} of ${b.units} topics · ${b.pct}%</span></a>`; }).join('')}</div>
  <a class="mini link" href="#/groups">🔗 Study groups — related topics across papers (${GROUPS.length}) →</a></div>`;
};
views.subjects = views.syllabus;

// ---------- Study groups (related topics across papers) ----------
const gStat = g => { const us = g.units.filter(x => UNITS.some(u => u.id === x)); return { us, done: us.filter(x => L.isCovered(S.prog[x])).length, started: us.filter(x => S.prog[x] && S.prog[x].status !== 'not').length }; };
views.groups = () => `<div class="wrap"><a href="#/subjects" class="back">← My Subjects</a><h1>🔗 Study groups</h1>
  <p class="sub">Related topics from different papers, joined so one reading covers several papers. Every syllabus topic is in at least one group. The daily plan picks topics from groups you have started.</p>
  ${GROUPS.map(g => { const st = gStat(g); const pct = st.us.length ? Math.round(st.done / st.us.length * 100) : 0;
    const subs = [...new Set(st.us.map(x => SUBJ[UNITS.find(u => u.id === x).subject].short))].join(' · ');
    return `<a class="pl-row" href="#/group/${g.n}"><span class="tag">${g.n}</span><div class="grow"><b>${esc(g.name)}</b><div class="muted sm">${esc(subs)}</div><div class="bar2"><i style="width:${pct}%"></i></div></div><span class="sm">${st.done}/${st.us.length}</span></a>`; }).join('')}</div>`;
views.group = n => {
  const g = GROUPS.find(x => x.n === +n); if (!g) return views.groups();
  const st = gStat(g), t = today();
  const rows = st.us.map(x => { const u = UNITS.find(v => v.id === x), p = S.prog[x], es = L.effectiveStatus(p, t);
    return `<a class="mini link" href="${ulink(x)}"><span class="tk-dot" style="background:${SUBJ[u.subject].color}"></span><span class="grow"><b>${esc(SUBJ[u.subject].short)}</b> · ${esc(u.title)}<div class="muted sm">${esc(u.topicRef)} · ${esc(u.topic)}</div></span><span class="pill st-${es}">${L.STATUS[es] || es}</span></a>`; }).join('');
  const prev = GROUPS.find(x => x.n === g.n - 1), next = GROUPS.find(x => x.n === g.n + 1);
  return `<div class="wrap"><a href="#/groups" class="back">← Study groups</a><h1>Group ${g.n}: ${esc(g.name)}</h1>
  <p class="sub">${st.done} of ${st.us.length} topics completed · ${st.started} started. Study these together: notes from one help the others.</p>${rows}
  <div class="row between" style="margin-top:16px">${prev ? `<a class="btn sm" href="#/group/${prev.n}">← Group ${prev.n}</a>` : '<span></span>'}${next ? `<a class="btn sm" href="#/group/${next.n}">Group ${next.n} →</a>` : '<span></span>'}</div></div>`;
};

const UNAME = id => { const u = UNITS.find(x => x.id === id); return u ? `${SUBJ[u.subject].short}: ${u.title.split(/[:(;]/)[0].trim().slice(0, 50)}` : id; };
const ulink = id => { const u = UNITS.find(x => x.id === id); return u ? `#/subject/${u.subject}/${u.id}` : '#/groups'; };
const relHTML = uid => { const gs = groupsOf(uid); if (!gs.length) return '';
  const rel = relatedOf(uid).filter(x => UNITS.some(u => u.id === x));
  return `<div class="rel">${gs.map(g => `<a class="tag okt" href="#/group/${g.n}">Group ${g.n}: ${esc(g.name)}</a>`).join('')}${rel.map(x => `<a class="tag" href="${ulink(x)}">${L.isCovered(S.prog[x]) ? '✓ ' : ''}${esc(UNAME(x))}</a>`).join('')}</div>`; };
views.subject = (arg) => {
  const [id, focus] = String(arg || '').split('/');
  const s = SUBJ[id]; if (!s) return views.syllabus();
  if (focus) { const fu = UNITS.find(u => u.id === focus); if (fu) OPEN.add(fu.topicId); }
  const fi = focus ? UNITS.findIndex(u => u.id === focus) : -1;
  const nav = fi < 0 ? '' : `<div class="card row between"><a class="btn sm" href="${fi > 0 ? ulink(UNITS[fi - 1].id) : '#/subjects'}">← Previous topic</a><a class="btn sm" href="#/groups">🔗 Study groups</a><a class="btn sm" href="${fi < UNITS.length - 1 ? ulink(UNITS[fi + 1].id) : '#/subjects'}">Next topic →</a></div>`;
  const t = today(), comp = L.syllabusCompletion(UNITS, S.prog).by[id];
  const topics = s.topics.map(tp => {
    const us = UNITS.filter(u => u.topicId === tp.id);
    const cov = us.filter(u => L.isCovered(S.prog[u.id])).length;
    const rows = us.map(u => { const p = S.prog[u.id], st = L.effectiveStatus(p, t);
      return `<div class="unit ${u.id === focus ? 'focus' : ''}" id="u-${u.id}"><div class="unit-main"><div class="unit-title">${esc(u.title)}</div><div class="unit-meta">${fmtMin(p?.minutes || 0)} studied${p?.nextRev && L.isCovered(p) ? ' · revise ' + p.nextRev : ''}</div>${relHTML(u.id)}</div>
        <div class="unit-act"><select data-act="set-status" data-id="${u.id}" class="st-sel st-${st}" aria-label="Status">${L.MANUAL_STATUSES.map(k => `<option value="${k}" ${p?.status === k || (!p && k === 'not') ? 'selected' : ''}>${L.STATUS[k]}</option>`).join('')}${p?.status === 'mastered' ? '<option value="mastered" selected>Completed</option>' : ''}</select>
        <button class="btn sm" data-act="unit-start" data-id="${u.id}" title="Study now">▶</button><button class="btn sm ${S.notes[u.id]?.text ? 'has' : ''}" data-act="note" data-id="${u.id}" title="Notes">📝</button></div></div>`; }).join('');
    return `<details class="topic" data-topic="${tp.id}" ${OPEN.has(tp.id) ? 'open' : ''}><summary><span class="grow">${esc(tp.ref)} · ${esc(tp.title)}</span><span class="muted sm">${cov}/${us.length}</span></summary>${rows}</details>`;
  }).join('');
  return `<div class="wrap"><a href="#/subjects" class="back">← My Subjects</a><h1>${s.icon} ${esc(s.name)}</h1>
  <p class="sub">${comp.pct}% complete · ${comp.done} of ${comp.units} topics · FPSC syllabus ${s.pages}</p>${nav}${topics}
  <p class="muted sm">Statuses: Not Started → Learning → Practiced → Ready for Revision → Completed (after passing a test). "Needs Improvement" is set by weak test results.</p></div>`;
};

// ---------- My Progress ----------
views.progress = () => {
  const t = today(), comp = L.syllabusCompletion(UNITS, S.prog), plans = Object.values(S.plans);
  const day = L.periodPct(plans, t, t), week = L.periodPct(plans, L.weekStart(t), t), month = L.periodPct(plans, L.monthStart(t), t);
  const compUnits = UNITS.filter(u => !SUBJ[u.subject].optional), csUnits = UNITS.filter(u => SUBJ[u.subject].optional);
  const w = us => { const tot = us.reduce((a, u) => a + u.weight, 0) || 1; const f = pred => Math.round(us.filter(u => pred(S.prog[u.id])).reduce((a, u) => a + u.weight, 0) / tot * 100); return {
    read: f(p => p && p.status !== 'not'), practiced: f(p => L.isCovered(p)), revised: f(p => (p?.revStage || 0) >= 1), ready: f(p => p && ['passed', 'mastered'].includes(p.status)) }; };
  const c = w(compUnits), k = w(csUnits);
  const rm = P.roadmap(S.settings, UNITS, S.prog, t);
  const dm = L.dailyMinutes(S.sessions); const days = []; for (let i = 6; i >= 0; i--) days.push(L.addDays(t, -i));
  const revDone = S.sessions.filter(x => x.kind === 'revision').length;
  const ladder = x => `<div class="lad"><div><b>${x.read}%</b><span>Read</span></div><div><b>${x.practiced}%</b><span>Practiced</span></div><div><b>${x.revised}%</b><span>Revised</span></div><div><b>${x.ready}%</b><span>Exam-ready</span></div></div>`;
  return `<div class="wrap"><h1>My Progress</h1><p class="sub">Based on topics you practiced and passed — not on time spent.</p>
  <div class="lbl">COMPULSORY SUBJECTS</div>${ladder(c)}
  <div class="lbl">COMPUTER SCIENCE <span class="muted sm">(goal ${P.CS_MAIN_PCT}% in 6 months)</span></div>${ladder(k)}
  <div class="lbl">SUBJECTS</div>
  ${SUBJECTS.map(s => { const r = rm[s.id], b = comp.by[s.id]; return `<a class="pl-row" href="#/subject/${s.id}"><span class="tk-dot" style="background:${s.color}"></span><div class="grow"><b>${esc(s.short)}</b><div class="bar2"><i style="width:${b.pct}%;background:${s.color}"></i><em style="left:${Math.min(100, r.expectedPct)}%"></em></div></div><span class="sm">${b.pct}%</span><span class="tag ${r.status === 'behind' ? 'op' : 'okt'}">${{ ahead: 'Ahead', on: 'On schedule', behind: 'Behind' }[r.status]}</span></a>`; }).join('')}
  <div class="lbl">STUDY TIME</div>
  <div class="tgt"><div><b>${day.pct}%</b><span>today's plan</span></div><div><b>${week.pct}%</b><span>this week</span></div><div><b>${month.pct}%</b><span>this month</span></div><div><b>${revDone}</b><span>revisions done</span></div></div>
  <div class="days">${days.map(d => `<div><i style="height:${Math.min(100, (dm[d] || 0) / Math.max(60, L.plannedMinutes(S.settings, SUBJECTS)) * 100)}%"></i><span>${L.parse(d).toLocaleDateString(undefined, { weekday: 'short' })}</span><em>${fmtMin(dm[d] || 0)}</em></div>`).join('')}</div>
  <div class="row gap" style="margin-top:16px"><a class="btn" href="#/plan">📅 My CSS plan</a><a class="btn" href="#/analytics">📊 Test analytics</a></div></div>`;
};

// ---------- Daily Resources / English Lab / More ----------
views.resources = () => `<div class="wrap">${FEED.viewFeed().replace('<a href="#/today" class="back">← Today</a><h1>📥 Daily Content Manager</h1>', '<h1>Daily Resources</h1>')}
  <div class="row gap"><a class="btn" href="#/news">📰 My newspaper notes</a></div>
  <p class="muted sm">Coming next (Stage 4): fresh, dated links from Dawn, BBC, Al Jazeera, UN and other trusted sources, picked for today's topics.</p></div>`;
views.english = () => `<div class="wrap"><h1>English Lab</h1><p class="sub">Grammar, vocabulary and writing from beginner level.</p>
  <a class="mini link" href="#/vocab">🔤 Vocabulary — my words and daily practice →</a>
  <a class="mini link" href="#/written">✍️ Writing practice — précis, comprehension, essays →</a>
  <a class="mini link" href="#/mcq">✅ Grammar MCQs (Précis & Composition) →</a>
  <button class="mini link" data-act="chat-open">💬 Ask the Mentor: translate, explain grammar, check a sentence →</button>
  <p class="muted sm">Coming in Stage 4: a step-by-step grammar course (parts of speech → tenses → voice → narration → punctuation), translator and exercises that adapt to your mistakes.</p></div>`;
views.more = () => `<div class="wrap"><h1>More</h1>
  ${[['library', '📚', 'My Library'], ['resources', '📰', 'Daily Resources'], ['english', '🔤', 'English Lab'], ['revision', '🔁', 'Revision'], ['progress', '📈', 'My Progress'], ['plan', '📅', 'My CSS plan'], ['settings', '⚙️', 'Settings']].map(([r, i, n]) => `<a class="mini link" href="#/${r}">${i} ${n} →</a>`).join('')}</div>`;

views.optional = () => {
  const groups = OPTIONAL_GROUPS.map(g => {
    const fin = S.settings.finalized || [];
    const subs = OPTIONAL.filter(o => o.group === g.group).map(o => `<div class="mini"><span class="grow">${o.code}. ${esc(o.name)} <span class="muted sm">${o.marks}</span></span>${fin.includes(o.code) ? '<span class="tag okt">Selected</span>' : '<span class="tag">Exploring</span>'}</div>`).join('');
    return `<div class="lbl">GROUP ${g.group} <span class="muted sm">${esc(g.rule)}</span></div>${subs}`;
  }).join('');
  return `<div class="wrap"><a href="#/subjects" class="back">← My Subjects</a><h1>Optional subjects</h1><p class="sub">Choose 600 marks in total. Selected so far: ${(S.settings.finalized || []).reduce((a, c) => a + (OPTIONAL.find(o => o.code === c)?.marks || 0), 0)} marks.</p>${groups}</div>`;
};

// ---------- Settings (grouped) ----------
views.settings = () => {
  const st = S.settings, cfg = Sync.getConfig(), ss = Sync.syncState;
  const statusTxt = { off: 'Not set up', 'signed-out': 'Please sign in', idle: `Synced${ss.last ? ' at ' + ss.last.toLocaleTimeString() : ''}`, syncing: 'Syncing…', offline: 'Offline — will sync later', error: 'Error: ' + (ss.error || '') }[ss.status] || ss.status;
  const grp = (icon, title, value, body, open) => `<details class="set" ${open ? 'open' : ''}><summary><span>${icon}</span><b class="grow">${title}</b><span class="muted sm">${value}</span><span class="tk-chev">›</span></summary><div class="set-b">${body}</div></details>`;
  const save = `<div class="row end"><button class="btn p" data-act="save-settings">Save</button></div>`;
  const total = L.plannedMinutes(st, SUBJECTS);
  return `<div class="wrap"><h1>Settings</h1>
  <div class="lbl">STUDY</div>
  <div class="setg">
  ${grp('🕒', 'Daily study time', fmtMin(total), `<p class="muted sm">Minutes per day. Breaks are not counted. Compulsory subjects are your fixed 12-hour target; the rest is separate.</p>
    <div class="hours">${SUBJECTS.map(s => `<label class="field">${esc(s.short)}<input type="number" min="0" max="600" step="15" data-hours="${s.id}" value="${st.hours[s.id] ?? 0}"></label>`).join('')}
    <label class="field">Newspaper<input id="s-news" type="number" min="0" max="300" step="15" value="${st.newsMin}"></label>
    <label class="field">Vocabulary<input id="s-vocab" type="number" min="0" max="300" step="15" value="${st.vocabMin}"></label>
    <label class="field">Extra revision<input id="s-rev" type="number" min="0" max="300" step="15" value="${st.revisionMin}"></label></div>
    <label class="check"><input type="checkbox" id="s-newsca" ${st.countNewsAsCA ? 'checked' : ''}> Count newspaper time as Current Affairs</label>${save}`)}
  ${grp('🎯', 'Tests and passing', `${st.passPct}%`, `<label class="field">Pass mark for a topic test (%)<input id="s-pass-pct" type="number" min="40" max="100" value="${st.passPct}"></label>
    <label class="field">Score for "Completed" with confidence (%)<input id="s-mast-pct" type="number" min="50" max="100" value="${st.masteryPct}"></label>
    <label class="field">Tests needed at that score<input id="s-mast-n" type="number" min="1" max="10" value="${st.masteryTests}"></label>${save}`)}
  ${grp('👤', 'Profile', esc(st.name || '—'), `<label class="field">Your name<input id="s-name" value="${esc(st.name)}" maxlength="40"></label>
    <label class="field">Target exam<input id="s-exam" value="${esc(st.examLabel)}" maxlength="20"></label>
    <label class="field">Minimum minutes for a study day to count<input id="s-streak" type="number" min="10" max="240" step="5" value="${st.streakMin}"></label>
    <input id="s-pass" type="hidden" value="${st.firstPassDays}"><p class="muted sm">Plan started: ${st.startDate}</p>${save}`)}
  </div>
  <div class="lbl">ACCOUNT</div>
  <div class="setg">
  ${grp('☁️', 'Sync (phone ⇄ laptop)', esc(statusTxt), !cfg ? `<label class="field">Supabase Project URL<input id="c-url" placeholder="https://xxxx.supabase.co"></label><label class="field">Supabase anon public key<input id="c-key"></label><div class="row end"><button class="btn p" data-act="save-sync">Save</button></div>`
    : ss.user ? `<p>Signed in as <b>${esc(ss.user.email)}</b></p><div class="row gap"><button class="btn p" data-act="sync-now">Sync now</button><button class="btn" data-act="sign-out">Sign out</button><button class="btn" data-act="sync-reset">Remove setup</button></div>`
    : `<label class="field">Email<input id="a-email" type="email" autocomplete="email"></label><label class="field">Password<input id="a-pass" type="password" autocomplete="current-password"></label><div class="row gap"><button class="btn p" data-act="sign-in">Sign in</button><button class="btn" data-act="sign-up">Create account</button></div>`)}
  ${grp('✨', 'AI Mentor (Gemini, free)', ai.ready() ? 'On' : 'Off', `<p class="muted sm">Free tier with your own key. The key stays on this device only. Never turn on billing. Free-tier prompts may be used by Google to improve its products.</p>
    ${ai.ready() ? `<p>Model: ${esc(ai.model() || 'auto')}</p><div class="row gap"><button class="btn" data-act="ai-test">Test</button><button class="btn" data-act="ai-remove">Remove key</button></div>` : `<label class="field">Gemini API key<input id="ai-key" type="password" autocomplete="off"></label><div class="row end"><button class="btn p" data-act="ai-save">Save key</button></div>`}`)}
  ${grp('💾', 'Backup', '', `<p class="muted sm">Download everything (progress, notes, tests, plans) as one file.</p><div class="row gap"><button class="btn" data-act="export">Download backup</button><label class="btn">Restore backup<input type="file" id="imp" accept=".json" hidden></label></div>`)}
  </div>
  <div class="lbl">ABOUT</div>
  <div class="setg">${grp('ℹ️', 'About this app', 'v4.2', `<p class="muted sm">CSS Prep v4.2. Syllabus: ${esc(SOURCE)}. ${UNITS.length} topics in ${SUBJECTS.length} subjects.</p><button class="btn danger sm" data-act="reset">Erase all data on this device</button>`)}</div></div>`;
};


// ======================= page context for the AI tutor =======================
function pageContext() {
  const r = route();
  try {
    if (r.name === 'mcq') {
      const run = JSON.parse(localStorage.getItem('css-mcq-session') || 'null');
      if (run && !run.finished) {
        const q = QB_MCQS.find(x => x.id === run.ids[run.i]); if (!q) return '';
        const a = run.answers[q.id];
        return `MCQ (AI-generated practice question): ${q.q}\nOptions: ${q.opts.map((o, i) => 'ABCD'[i] + ') ' + o).join('; ')}\n` + (a != null ? `She chose ${'ABCD'[a]}; correct answer is ${'ABCD'[q.ans]}. Explanation: ${q.exp}` : 'She has NOT answered yet — do not reveal the answer unless she asks for it.');
      }
      return 'MCQ practice setup page.';
    }
    if (r.name === 'mock') return 'She is taking a timed MOCK EXAM. Do NOT give answers to the current exam questions; only general study advice.';
    if (r.name === 'write' || r.name === 'evaluate') {
      const qtext = document.querySelector('.qfull')?.innerText || ''; const ans = document.querySelector('#ans')?.value || '';
      return `Written question: ${qtext.slice(0, 1500)}${ans ? '\nHer current answer draft: ' + ans.slice(0, 2000) : ''}`;
    }
    if (r.name === 'subject' && SUBJ[r.arg]) { const open = [...document.querySelectorAll('details.topic[open] summary')].map(s => s.innerText.replace(/\s+/g, ' ').trim()).join('; '); return `Syllabus of ${SUBJ[r.arg].name} (official FPSC CE-2016).${open ? ' Open topics: ' + open : ''}`; }
    if (r.name === 'papers' && r.arg) return 'Past paper: ' + (document.querySelector('h1')?.innerText || '') + '\n' + [...document.querySelectorAll('.qfull')].slice(0, 6).map(e => e.innerText.slice(0, 300)).join('\n');
    if (r.name === 'vocabpractice') return 'Vocabulary flashcard practice.';
    if (r.name === 'today') { const p = S.plans[today()]; return "Today's study plan: " + (p ? p.tasks.map(t => t.title + (t.done ? ' (done)' : '')).join('; ') : ''); }
    return { syllabus: 'Syllabus overview', progress: 'Progress page', practice: 'Practice hub', revision: 'Revision Center', analytics: 'Analytics', vocab: 'Vocabulary list', news: 'Newspaper log', library: 'Library', feed: 'Daily content manager', settings: 'Settings' }[r.name] || '';
  } catch { return ''; }
}

// ======================= router & render =======================
function route() {
  const h = location.hash.replace(/^#\/?/, '') || 'today';
  const i = h.indexOf('/'); const name = i < 0 ? h : h.slice(0, i); const arg = i < 0 ? undefined : h.slice(i + 1);
  return { name: views[name] ? name : 'today', arg };
}
function render() {
  const r = route();
  $('#view').innerHTML = views[r.name](r.arg);
  const NAVMAP = { group: 'subjects', groups: 'subjects', subject: 'subjects', syllabus: 'subjects', optional: 'subjects', plan: 'progress', analytics: 'progress', vocab: 'english', vocabpractice: 'english', news: 'resources', feed: 'resources' };
  const navName = NAVMAP[r.name] || (['library', 'revision', 'resources', 'english', 'progress', 'settings', 'today', 'more'].includes(r.name) ? r.name : PRACTICE_VIEWS.includes(r.name) ? 'practice' : r.name);
  document.querySelectorAll('[data-view]').forEach(a => a.classList.toggle('active', a.dataset.view === navName));
  PR.wireMcqSetup(); PR.wireWritten(); PR.wireWrite(); PR.wirePapers(); MK.wireMock(); MK.wireEvaluate(); EN.wireVocab(); EN.wireNews(); LBY.wireLibrary(); FEED.wireFeed();
  renderTimerBar();
  const imp = $('#imp'); if (imp) imp.onchange = importBackup;
}
window.addEventListener('hashchange', () => { render(); const f = document.querySelector('.unit.focus'); f ? f.scrollIntoView({ block: 'center' }) : window.scrollTo(0, 0); CHAT.renderChat(); });

// ======================= actions =======================
const findTask = id => S.plans[id.slice(0, 10)]?.tasks.find(t => t.id === id);

document.addEventListener('click', async e => {
  const el = e.target.closest('[data-act]'); if (!el) return;
  const act = el.dataset.act, id = el.dataset.id;
  if (await PR.practiceAction(act, el)) { if (await RV.applyTestResults() && !['write', 'mcq'].includes(route().name)) render(); return; }
  if (await MK.mockAction(act, el)) { if (await RV.applyTestResults()) render(); return; }
  if (await RV.revisionAction(act, el)) return;
  if (await EN.englishAction(act, el)) return;
  if (await LBY.libraryAction(act, el)) return;
  if (await CHAT.chatAction(act, el)) return;
  if (await FEED.feedAction(act, el)) return;
  if (act === 'modal-close') return closeModal();
  if (act === 'tk-toggle') { TOPEN.has(id) ? TOPEN.delete(id) : TOPEN.add(id); render(); return; }
  if (act === 'tk-step') return; // handled by change listener
  if (act === 'task-complete') {
    const tk = findTask(id);
    const g = tk.subject && SUBJ[tk.subject] ? P.guide(tk, tk.unitId ? UNIT[tk.unitId] : null, SUBJ[tk.subject], guideCtx()) : { steps: [] };
    const open = g.steps.filter((x, i) => !x.brk && !tk.steps?.[i]).length;
    if (open && !confirm(`${open} step(s) are not ticked yet. Mark this task complete anyway?`)) return;
    const tm = timer.get();
    if (tm && tm.taskId === tk.id) { openFinishDialog(tm, timer.elapsed(tm) / 60000, true, true); return; }
    openFinishDialog({ taskId: tk.id, unitId: tk.unitId, subject: tk.subject, kind: tk.kind === 'learn' ? 'learn' : tk.kind, title: tk.title }, tk.planned, false, tk.kind === 'learn');
    return;
  }
  if (act === 'task-test') {
    const tk = findTask(id), t = today();
    let topics, title;
    if (tk.kind === 'weeklytest') { topics = P.topicsStudied(S.sessions, UNITS, tk.subject, L.addDays(t, -7), t); title = 'Weekly test: ' + SUBJ[tk.subject].short; }
    else if (tk.kind === 'monthlytest') { topics = P.topicsStudied(S.sessions, UNITS, tk.subject, L.monthStart(t), t); title = 'Monthly test: ' + SUBJ[tk.subject].short; }
    else { topics = [UNIT[tk.unitId].topicId]; title = 'Topic test: ' + UNIT[tk.unitId].topic; }
    if (!PR.startTopicTest(topics, title)) { toast(topics.length ? 'No MCQs for these topics yet — practise a written question instead' : 'No topics studied in this period yet'); location.hash = '#/written'; }
    return;
  }
  if (act === 'res-open') {
    if (el.dataset.kind === 'pp') location.hash = '#/write/' + el.dataset.id;
    else await LBY.libraryAction('lib-open', { dataset: { id: el.dataset.id } });
    return;
  }
  if (act === 'task-start') {
    const tk = findTask(id); startTimer({ taskId: tk.id, unitId: tk.unitId, subject: tk.subject, kind: tk.kind, title: tk.title }); render();
  }
  if (act === 'task-done' || act === 'task-more') {
    const tk = findTask(id); openFinishDialog({ taskId: tk.id, unitId: tk.unitId, subject: tk.subject, kind: tk.kind, title: tk.title }, act === 'task-done' ? tk.planned : 15, false);
  }
  if (act === 'task-edit') {
    const tk = findTask(id);
    modal(`<h3>Edit today's task</h3><p class="muted sm">${esc(tk.title)}</p>
      <label class="field">Planned minutes<input id="e-min" type="number" min="5" max="600" step="5" value="${tk.planned}"></label>
      <div class="row between" style="margin-top:.8rem"><button class="btn danger sm" id="e-del">Remove from today</button>
      <span class="row gap"><button class="btn ghost" data-act="modal-close">Cancel</button><button class="btn primary" id="e-save">Save</button></span></div>`);
    const plan = S.plans[id.slice(0, 10)];
    $('#e-save').onclick = async () => { tk.planned = Math.min(600, Math.max(5, Math.round(+$('#e-min').value || tk.planned))); plan.target = plan.tasks.reduce((a, t) => a + t.planned, 0); S.plans[plan.id] = await db.put('plans', plan); closeModal(); Sync.scheduleSync(); render(); };
    $('#e-del').onclick = async () => { plan.tasks = plan.tasks.filter(t => t.id !== tk.id); plan.target = plan.tasks.reduce((a, t) => a + t.planned, 0); S.plans[plan.id] = await db.put('plans', plan); closeModal(); Sync.scheduleSync(); render(); toast('Removed from today'); };
  }
  if (act === 'unit-start') { const u = UNIT[id]; startTimer({ taskId: null, unitId: u.id, subject: u.subject, kind: 'learn', title: u.title }); }
  if (act === 'timer-toggle') {
    const t = timer.get(); if (!t) return;
    if (t.running) timer.set({ ...t, acc: timer.elapsed(t), running: false }); else timer.set({ ...t, start: Date.now(), running: true });
  }
  if (act === 'timer-stop') { const t = timer.get(); if (t) openFinishDialog(t, timer.elapsed(t) / 60000, true); }
  if (act === 'timer-cancel') { if (confirm('Discard this timer? The time will not be saved.')) { timer.set(null); render(); } }
  if (act === 'log-open') openLogDialog();
  if (act === 'replan') {
    if (!confirm("Rebuild today's unfinished tasks based on your latest progress? Finished tasks are kept.")) return;
    const t = today(), old = S.plans[t], fresh = P.buildPlan2(t, S.settings, UNITS, S.prog, S.sessions, SUBJECTS);
    const keep = old.tasks.filter(x => x.done);
    fresh.tasks = [...keep, ...fresh.tasks.filter(x => !keep.some(k => k.id === x.id))];
    S.plans[t] = await db.put('plans', fresh); render(); toast('Plan updated');
  }
  if (act === 'note') openNote(id);
  if (act === 'save-settings') {
    const st = S.settings;
    st.name = $('#s-name').value.trim();
    const hours = { ...st.hours };
    document.querySelectorAll('[data-hours]').forEach(i => { hours[i.dataset.hours] = Math.min(600, Math.max(0, Math.round(+i.value || 0))); });
    st.hours = hours;
    const clampMin = (v, d) => Math.min(300, Math.max(0, Math.round(isNaN(+v) || v === '' ? d : +v)));
    st.newsMin = clampMin($('#s-news').value, 30); st.vocabMin = clampMin($('#s-vocab').value, 30); st.revisionMin = clampMin($('#s-rev').value, 30);
    st.countNewsAsCA = $('#s-newsca').checked;
    st.passPct = Math.min(100, Math.max(40, +$('#s-pass-pct').value || 70));
    st.masteryPct = Math.min(100, Math.max(50, +$('#s-mast-pct').value || 85));
    st.masteryTests = Math.min(10, Math.max(1, +$('#s-mast-n').value || 2));
    st.streakMin = Math.min(240, Math.max(10, +$('#s-streak').value || 30));
    st.firstPassDays = Math.min(730, Math.max(30, +$('#s-pass').value || 180));
    st.examLabel = $('#s-exam').value.trim() || 'CE-2028';
    S.settings = await db.put('meta', st); Sync.scheduleSync(); refreshSubjects(); toast('Settings saved. Tap ↻ Re-plan on Today to apply new hours to today.'); render();
  }
  if (act === 'save-sync') {
    const url = $('#c-url').value, key = $('#c-key').value;
    if (!/^https:\/\/.+/.test(url.trim()) || key.trim().length < 20) return toast('Please paste both values exactly');
    Sync.saveConfig(url, key); await Sync.initSync(); render();
  }
  if (act === 'sign-in' || act === 'sign-up') {
    const em = $('#a-email').value.trim(), pw = $('#a-pass').value;
    if (!em || pw.length < 6) return toast('Enter email and a password of 6+ characters');
    try {
      if (act === 'sign-up') { const d = await Sync.signUp(em, pw); toast(d.session ? 'Account created ✓' : 'Account created — check your email to confirm, then sign in'); if (d.session) await Sync.syncNow(); }
      else { await Sync.signIn(em, pw); toast('Signed in ✓'); }
    } catch (err) { toast('⚠ ' + err.message); }
    render();
  }
  if (act === 'sign-out') { await Sync.signOut(); render(); }
  if (act === 'sync-now') { await Sync.syncNow(); render(); }
  if (act === 'sync-reset') { if (confirm('Remove sync setup from this device? Your local data stays.')) { Sync.clearConfig(); render(); } }
  if (act === 'ai-save') { const k = $('#ai-key').value.trim(); if (k.length < 20) return toast('Paste the full key'); ai.setKey(k); try { const m = await detectModel(); toast('Gemini connected ✓ (' + m + ')'); } catch (err) { toast('⚠ ' + err.message); } render(); }
  if (act === 'ai-test') { try { const m = await detectModel(); toast('Gemini works ✓ (' + m + ')'); } catch (err) { toast('⚠ ' + err.message); } render(); }
  if (act === 'ai-remove') { if (confirm('Remove the Gemini key from this device?')) { ai.setKey(''); render(); } }
  if (act === 'export') exportBackup();
  if (act === 'reset') {
    if (prompt('This erases ALL data on this device (cloud copy is not touched). Type ERASE to confirm.') !== 'ERASE') return;
    await db.clearAll(); localStorage.removeItem(TKEY); location.reload();
  }
});

document.addEventListener('change', async e => {
  const stp = e.target.closest('[data-act="tk-step"]');
  if (stp) { const tk = findTask(stp.dataset.id); const plan = S.plans[tk.id.slice(0, 10)]; tk.steps = { ...(tk.steps || {}), [stp.dataset.i]: stp.checked }; S.plans[plan.id] = await db.put('plans', plan); Sync.scheduleSync(); return; }
  const el = e.target.closest('[data-act="set-status"]'); if (!el) return;
  const id = el.dataset.id, v = el.value, t = today();
  const p = { id, status: 'not', minutes: 0, revStage: 0, ...(S.prog[id] || {}) };
  p.status = v; p.testTs = Date.now(); // only tests taken after this change can alter it
  if (v === 'done' && !p.completedAt) { p.completedAt = t; p.nextRev = L.addDays(t, 1); p.revStage = p.revStage || 0; celebrate(); }
  if (v === 'not' || v === 'learning') { delete p.completedAt; delete p.nextRev; }
  S.prog[id] = await db.put('progress', p); Sync.scheduleSync(); toast(`Status: ${L.STATUS[v]}`); render();
});

function openLogDialog() {
  const opts = SUBJECTS.map(s => `<option value="${s.id}">${s.icon} ${esc(s.name)}</option>`).join('');
  modal(`<h3>Log other study</h3><p class="muted sm">For study done outside today's plan (e.g., a class or book reading). Counts for streaks, hours and XP — not for plan achievement %.</p>
    <label class="field">Subject<select id="l-sub">${opts}</select></label>
    <label class="field">Unit (optional)<select id="l-unit"></select></label>
    <label class="field">Minutes<input id="l-min" type="number" min="1" max="600" value="30"></label>
    <label class="check"><input type="checkbox" id="l-fin"> I finished this unit</label>
    <div class="row end"><button class="btn ghost" data-act="modal-close">Cancel</button><button class="btn primary" id="l-save">Save</button></div>`);
  const fill = () => {
    const sid = $('#l-sub').value;
    $('#l-unit').innerHTML = '<option value="">— General study —</option>' + UNITS.filter(u => u.subject === sid).map(u => `<option value="${u.id}">${esc(u.title.slice(0, 80))}</option>`).join('');
  };
  $('#l-sub').onchange = fill; fill();
  $('#l-save').onclick = async () => {
    const m = +$('#l-min').value; if (!(m >= 1)) return toast('Enter minutes');
    const unitId = $('#l-unit').value || null;
    closeModal();
    await completeWork({ taskId: null, unitId, subject: $('#l-sub').value, kind: 'manual', title: unitId ? UNIT[unitId].title : 'General study', minutes: m, finishedUnit: !!unitId && $('#l-fin').checked });
  };
}

function openNote(id) {
  const u = UNIT[id];
  modal(`<h3>📝 Notes</h3><p class="muted sm">${esc(u.title)}<br>${esc(u.ref)}</p>
    <textarea id="n-text" rows="12" placeholder="Write key points, definitions, examples, quotes, new words…">${esc(S.notes[id]?.text || '')}</textarea>
    <div class="row end"><button class="btn ghost" data-act="modal-close">Close</button><button class="btn primary" id="n-save">Save notes</button></div>`);
  $('#n-save').onclick = async () => {
    S.notes[id] = await db.put('notes', { id, text: $('#n-text').value, unit: id });
    Sync.scheduleSync(); closeModal(); toast('Notes saved'); render();
  };
}

async function exportBackup() {
  const data = { app: 'css-prep', version: 1, exported: new Date().toISOString() };
  for (const s of STORES) data[s] = await db.all(s);
  const blob = new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `css-prep-backup-${today()}.json`; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
async function importBackup(e) {
  const f = e.target.files[0]; if (!f) return;
  try {
    const data = JSON.parse(await f.text());
    if (data.app !== 'css-prep') throw new Error('Not a CSS Prep backup file');
    if (!confirm('Restore this backup? Newer records on this device are kept; older ones are replaced.')) return;
    for (const s of STORES) {
      for (const r of data[s] || []) {
        const cur = await db.get(s, r.id);
        if (!cur || (r._u || 0) > (cur._u || 0)) await db.putRaw(s, { ...r, _dirty: 1 });
      }
    }
    await loadAll(); await PR.loadPractice(); await EN.loadEnglish(); await LBY.loadLibrary(); await FEED.loadFeed(); await CHAT.loadChats(); await ensureSetup(); render(); toast('Backup restored ✓'); Sync.scheduleSync();
  } catch (err) { toast('⚠ ' + err.message); }
}

// ======================= boot =======================
async function boot() {
  const ctx = { S, db, $, esc, uid, toast, modal, closeModal, render: () => render(), Sync, today, UNITS: () => UNITS, SUBJ: () => SUBJ, SUBJECTS: () => SUBJECTS, bar,
    startUnitTimer: (id, kind) => { const u = UNIT[id]; startTimer({ taskId: null, unitId: u.id, subject: u.subject, kind, title: (kind === 'revision' ? 'Revise: ' : '') + u.title }); render(); },
    addDays: L.addDays, pageContext: () => pageContext(), libItems: () => LBY.LB.items,
    logSession: async ({ minutes, kind, subject, title }) => { const r = await db.put('sessions', { id: uid(), date: today(), minutes, subject, unitId: null, kind, taskId: null, title }); S.sessions.push(r); },
    logRevision: id => { const u = UNIT[id]; openFinishDialog({ taskId: null, unitId: u.id, subject: u.subject, kind: 'revision', title: 'Revise: ' + u.title }, 30, false); } };
  PR.initPractice(ctx); MK.initMock(ctx); RV.initRevision(ctx); EN.initEnglish(ctx); LBY.initLibrary(ctx); CHAT.initChat(ctx); FEED.initFeed(ctx);
  await loadAll();
  await PR.loadPractice();
  await EN.loadEnglish();
  await LBY.loadLibrary();
  await FEED.loadFeed();
  await CHAT.loadChats();
  await RV.applyTestResults();
  await ensureSetup();
  render();
  requestPersistence();
  CHAT.mountChat();
  Sync.syncState.listeners.add(st => {
    const el = $('#sync-dot'); if (el) { el.className = 'sync-dot ' + st.status; el.title = 'Sync: ' + st.status; }
    const s2 = $('#sync-status'); if (s2 && route().name === 'settings') render();
  });
  window.addEventListener('synced', async () => { await loadAll(); await PR.loadPractice(); await EN.loadEnglish(); await LBY.loadLibrary(); await FEED.loadFeed(); await CHAT.loadChats(); await RV.applyTestResults(); await ensureSetup(); if (!$('#modal').hidden || ['write', 'mcq', 'mock', 'evaluate', 'vocab', 'news', 'feed'].includes(route().name)) return; render(); });
  Sync.initSync();
  // New day while the app stays open
  let lastDay = today();
  setInterval(async () => { if (today() !== lastDay) { lastDay = today(); await ensureSetup(); render(); } }, 60000);
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
}
$('#modal').addEventListener('click', e => { if (e.target.id === 'modal') closeModal(); });
boot();
window.__app = { S, get UNITS() { return UNITS; }, L }; // for testing
