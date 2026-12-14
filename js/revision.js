// Stage 2 · M4 — Test-driven statuses, Revision Center, Analytics.
// Rules (thresholds from Settings):
//  • A "test" for a topic = one practice session or mock with at least MIN_Q questions
//    of that topic, OR an evaluated written answer linked to that topic.
//  • Latest test ≥ pass mark  → studied units of the topic become "Test Passed".
//  • Latest test < pass mark  → studied units become "Needs Improvement" and are
//    pushed to the front of revision (revision due today).
//  • "Mastered" only when the last N tests (Settings) are ALL ≥ mastery score.
//  • Units never studied are not changed by tests; time spent never creates mastery.
import { MCQS } from './qbank.js?v=2m6b';
import { P } from './practice.js?v=2m6b';
import * as L from './logic.js?v=2m6b';

let C = null;
export function initRevision(ctx) { C = ctx; }
export const MIN_Q = 3;
const STUDIED = ['done', 'passed', 'mastered', 'improve'];

// ---------- topic test history ----------
export function topicTests() {
  const by = {}; // topic -> [{ts, date, pct, n, kind, ref}]
  const sess = {};
  for (const a of P.attempts) {
    const k = a.sessionId + '|' + a.topic;
    const s = (sess[k] ||= { topic: a.topic, n: 0, right: 0, ts: 0, date: a.date, kind: a.mode === 'mock' ? 'MCQ mock' : 'MCQ practice' });
    s.n++; if (a.correct) s.right++; if (a.ts > s.ts) { s.ts = a.ts; s.date = a.date; }
  }
  for (const s of Object.values(sess)) if (s.n >= MIN_Q) (by[s.topic] ||= []).push({ ts: s.ts, date: s.date, pct: Math.round(s.right / s.n * 100), n: s.n, kind: s.kind });
  for (const a of P.answers) {
    if (!a.topic) continue;
    for (const e of (a.evals || []).filter(x => x.reliable !== false)) {
      const ts = Date.parse(e.date + 'T12:00:00') || a._u || 0;
      (by[a.topic] ||= []).push({ ts: Math.max(ts, a._u || 0), date: e.date, pct: Math.round(e.marks / e.outOf * 100), n: 1, kind: e.kind === 'self' ? 'Written (self-assessed)' : 'Written (AI-estimated, ' + e.kind + ')' });
    }
  }
  for (const t in by) by[t].sort((x, y) => x.ts - y.ts);
  return by;
}

// Apply new test evidence to unit statuses. Only evidence newer than what was
// last applied to a unit is used, so manual changes are respected afterwards.
export async function applyTestResults() {
  const { S, db } = C;
  const st = S.settings, tests = topicTests(), today = C.today();
  let changed = 0;
  for (const u of C.UNITS()) {
    const list = tests[u.topicId]; if (!list?.length) continue;
    const p = S.prog[u.id]; if (!p || !STUDIED.includes(p.status)) continue;
    const last = list[list.length - 1];
    if ((p.testTs || 0) >= last.ts) continue;
    const n = st.masteryTests || 2;
    const lastN = list.slice(-n);
    let status;
    if (last.pct < st.passPct) status = 'improve';
    else if (lastN.length >= n && lastN.every(t => t.pct >= st.masteryPct)) status = 'mastered';
    else status = 'passed';
    const np = { ...p, status, testTs: last.ts, lastTestPct: last.pct, lastTestDate: last.date };
    if (status === 'improve') np.nextRev = today;            // revise first
    else if (!np.nextRev) np.nextRev = L.addDays(today, L.REV_GAPS[Math.min(np.revStage || 0, L.REV_GAPS.length - 1)]);
    S.prog[u.id] = await db.put('progress', np); changed++;
  }
  if (changed) C.Sync.scheduleSync();
  return changed;
}

// ---------- Revision Center ----------
export function viewRevision() {
  const { S, esc } = C;
  const t = C.today(), units = C.UNITS(), tests = topicTests();
  const due = units.filter(u => L.effectiveStatus(S.prog[u.id], t) === 'due');
  const today = due.filter(u => S.prog[u.id].nextRev === t);
  const overdue = due.filter(u => S.prog[u.id].nextRev < t).sort((a, b) => S.prog[a.id].nextRev.localeCompare(S.prog[b.id].nextRev));
  const weak = units.filter(u => S.prog[u.id]?.status === 'improve').sort((a, b) => (S.prog[a.id].lastTestPct ?? 100) - (S.prog[b.id].lastTestPct ?? 100));
  // MCQs wrong last time, grouped by topic
  const last = {};
  for (const a of P.attempts) if (!last[a.qid] || a.ts > last[a.qid].ts) last[a.qid] = a;
  const wrongBy = {};
  for (const a of Object.values(last)) if (!a.correct) (wrongBy[a.topic] ||= []).push(a.qid);
  const weakAns = P.answers.filter(a => (a.evals || []).length && (a.evals.slice(-1)[0].marks / a.evals.slice(-1)[0].outOf * 100) < S.settings.passPct);
  const lowMocks = P.mocksAll.filter(m => m.kind === 'mock-mcq' && m.pct < S.settings.passPct).sort((a, b) => b.ts - a.ts).slice(0, 8);
  const hist = S.sessions.filter(s => s.kind === 'revision').sort((a, b) => b.date.localeCompare(a.date)).slice(0, 15);
  const tName = id => units.find(u => u.topicId === id)?.topic || id;
  const unitRow = (u, extra = '') => `<div class="wq"><div class="grow"><div class="sm"><span class="pill" style="background:${C.SUBJ()[u.subject].color}33">${C.SUBJ()[u.subject].icon} ${esc(C.SUBJ()[u.subject].short)}</span> ${extra}</div><div class="wq-t">${esc(u.title)}</div><div class="muted sm">${esc(u.topic)}</div></div>
    <button class="btn primary sm" data-act="rev-start" data-id="${u.id}">▶ Revise</button><button class="btn ghost sm" data-act="rev-log" data-id="${u.id}">✓ Log</button></div>`;
  const sec = (title, n, body, empty) => `<section class="card"><h3>${title} <span class="muted sm">${n}</span></h3>${n ? body : `<p class="muted sm">${empty}</p>`}</section>`;
  return `<h1>Revision Center</h1>
  <p class="muted">Spaced repetition: 1 → 3 → 7 → 21 → 45 days after a unit is studied. Weak test results move a unit to the front.</p>
  ${sec('🔥 Needs improvement (from tests)', weak.length, weak.map(u => unitRow(u, `<span class="pill st-improve">last test ${S.prog[u.id].lastTestPct ?? '–'}%</span>`)).join(''), 'No weak topics yet — keep testing yourself.')}
  ${sec('⏰ Overdue revisions', overdue.length, overdue.map(u => unitRow(u, `<span class="pill st-due">due ${S.prog[u.id].nextRev} · ${L.daysBetween(S.prog[u.id].nextRev, t)} days late</span>`)).join(''), 'Nothing overdue. 👍')}
  ${sec("📅 Today's revisions", today.length, today.map(u => unitRow(u, '<span class="pill st-due">due today</span>')).join(''), 'No revisions due today.')}
  ${sec('❌ MCQs you got wrong last time', Object.values(wrongBy).flat().length, Object.entries(wrongBy).map(([tp, ids]) => `<div class="opt"><span class="grow">${esc(tName(tp))}</span><span class="muted sm">${ids.length} question(s)</span><button class="btn ghost sm" data-act="rev-mcq" data-topic="${tp}">Practice these</button></div>`).join('') + `<div class="row end"><button class="btn primary sm" data-act="rev-mcq" data-topic="">Practice all ${Object.values(wrongBy).flat().length} mistakes</button></div>`, 'No wrong answers waiting.')}
  ${sec('✍️ Weak written answers', weakAns.length, weakAns.map(a => `<div class="opt"><span class="grow">${esc(a.question.slice(0, 120))}…</span><b>${a.evals.slice(-1)[0].marks}/${a.evals.slice(-1)[0].outOf}</b><a class="btn ghost sm" href="#/evaluate/${a.id}">Review</a></div>`).join(''), 'No evaluated answers below the pass mark.')}
  ${sec('📉 Low mock scores', lowMocks.length, lowMocks.map(m => `<div class="opt"><span class="grow">${esc(m.title)}</span><span class="muted sm">${m.date}</span><b>${m.pct}%</b><a class="btn ghost sm" href="#/mockresult/${m.id}">Review</a></div>`).join(''), 'No MCQ mocks below the pass mark.')}
  ${sec('🗂️ Revision history', hist.length, hist.map(s => `<div class="opt"><span class="grow">${esc(s.title || '')}</span><span class="muted sm">${s.date}</span><span>${s.minutes} min</span></div>`).join(''), 'No revisions logged yet.')}
  <p class="hint">Status rules: a test = a session/mock with ${MIN_Q}+ questions on a topic, or an evaluated written answer. Pass mark ${S.settings.passPct}% → "Test Passed"; below → "Needs Improvement"; "Mastered" = last ${S.settings.masteryTests} tests all ≥ ${S.settings.masteryPct}%. Only units you have studied change status. Change thresholds in Settings.</p>`;
}

// ---------- Analytics ----------
export function viewAnalytics() {
  const { S, esc } = C;
  const subs = C.SUBJECTS(), units = C.UNITS(), tests = topicTests(), t = C.today();
  const sOf = tp => (tp.startsWith('PRE') ? 'PRECIS' : tp.startsWith('ESSAY') ? 'ESSAY' : tp.split('-')[0]);
  const att = P.attempts;
  const pct = (a, b) => (b ? Math.round(a / b * 100) : null);
  const rows = subs.map(s => {
    const a = att.filter(x => x.subject === s.id), r = a.filter(x => x.correct).length;
    const ans = P.answers.filter(x => x.subject === s.id && x.status === 'submitted');
    const ev = ans.flatMap(x => (x.evals || []).slice(-1)).map(e => e.marks / e.outOf * 100);
    const mocks = P.mocksAll.filter(m => m.kind === 'mock-mcq' && (m.topics || []).length && m.topics.every(tp => sOf(tp) === s.id));
    // trend: accuracy in last 7 days vs previous 7
    const w1 = a.filter(x => x.date > L.addDays(t, -7)), w0 = a.filter(x => x.date <= L.addDays(t, -7) && x.date > L.addDays(t, -14));
    const p1 = pct(w1.filter(x => x.correct).length, w1.length), p0 = pct(w0.filter(x => x.correct).length, w0.length);
    const trend = p1 == null || p0 == null ? '–' : p1 > p0 ? `▲ ${p1 - p0}` : p1 < p0 ? `▼ ${p0 - p1}` : '＝';
    return `<tr><td>${s.icon} ${esc(s.short)}</td><td>${a.length}</td><td class="ok-t">${r}</td><td class="bad-t">${a.length - r}</td><td><b>${pct(r, a.length) ?? '–'}${a.length ? '%' : ''}</b></td><td>${ans.length}</td><td>${ev.length ? Math.round(ev.reduce((x, y) => x + y, 0) / ev.length) + '%' : '–'}</td><td>${mocks.length ? mocks.length + ' · avg ' + Math.round(mocks.reduce((x, m) => x + m.pct, 0) / mocks.length) + '%' : '–'}</td><td>${trend}</td></tr>`;
  }).join('');
  // topics
  const tAcc = {};
  for (const a of att) { const x = (tAcc[a.topic] ||= { n: 0, r: 0 }); x.n++; if (a.correct) x.r++; }
  const topicList = Object.entries(tAcc).filter(([, x]) => x.n >= 5).map(([tp, x]) => ({ tp, p: Math.round(x.r / x.n * 100), n: x.n }));
  const strong = [...topicList].sort((a, b) => b.p - a.p).slice(0, 5), weak = [...topicList].sort((a, b) => a.p - b.p).slice(0, 5);
  const wrongCount = {}; for (const a of att) if (!a.correct) wrongCount[a.qid] = (wrongCount[a.qid] || 0) + 1;
  const repeatTopics = {}; for (const [qid, c] of Object.entries(wrongCount)) if (c >= 2) { const q = MCQS.find(x => x.id === qid); if (q) repeatTopics[q.topic] = (repeatTopics[q.topic] || 0) + 1; }
  const topicIds = [...new Set(units.map(u => u.topicId))];
  const practicedTopics = new Set([...att.map(a => a.topic), ...P.answers.map(a => a.topic)].filter(Boolean));
  const noPractice = topicIds.filter(tp => !practicedTopics.has(tp));
  const needRev = units.filter(u => ['due', 'improve'].includes(L.effectiveStatus(S.prog[u.id], t))).length;
  const tName = tp => units.find(u => u.topicId === tp)?.topic || tp;
  const tl = (arr, f) => arr.length ? arr.map(f).join('') : '<p class="muted sm">Needs at least 5 answered MCQs in a topic.</p>';
  // overall
  const tot = att.length, right = att.filter(a => a.correct).length;
  const testsDone = P.mocksAll.filter(m => ['practice', 'mock-mcq', 'mock-written'].includes(m.kind)).length;
  const revDone = S.sessions.filter(s => s.kind === 'revision').length;
  const wk = att.filter(a => a.date >= L.weekStart(t)), mo = att.filter(a => a.date >= L.monthStart(t));
  // weekly accuracy for last 8 weeks
  const weeks = []; for (let i = 7; i >= 0; i--) { const ws = L.addDays(L.weekStart(t), -7 * i), we = L.addDays(ws, 6); const a = att.filter(x => x.date >= ws && x.date <= we); weeks.push({ ws, n: a.length, p: pct(a.filter(x => x.correct).length, a.length) }); }
  const chart = weeks.map(w => `<div class="col" title="Week of ${w.ws}: ${w.n} answered"><div class="colbar" style="height:${w.p ?? 0}%;${w.p == null ? 'opacity:.2' : ''}"></div><span>${w.ws.slice(5)}</span><em>${w.p == null ? '' : w.p + '%'}</em></div>`).join('');
  const levels = {}; for (const u of units) { const s = L.effectiveStatus(S.prog[u.id], t); levels[s] = (levels[s] || 0) + 1; }
  return `<h1>Analytics</h1>
  <div class="card note">📌 Time studied is not the same as mastery. Accuracy and test scores below measure performance; the Progress page measures time and syllabus coverage.</div>
  <section class="stats">
    <div class="card stat"><b>${pct(right, tot) ?? 0}%</b><span>Overall MCQ accuracy</span><em>${tot} answered</em></div>
    <div class="card stat"><b>${testsDone}</b><span>Tests completed</span><em>practice + mocks</em></div>
    <div class="card stat"><b>${P.answers.filter(a => a.status === 'submitted').length}</b><span>Written answers</span><em>${P.answers.filter(a => (a.evals || []).length).length} evaluated</em></div>
    <div class="card stat"><b>${revDone}</b><span>Revisions done</span><em>${needRev} units need revision</em></div>
  </section>
  <section class="card"><h3>This week / this month</h3>
    <div class="srow"><span class="sname">Week accuracy</span>${C.bar(pct(wk.filter(a => a.correct).length, wk.length) || 0, '#34d399')}<span class="sval">${wk.length ? pct(wk.filter(a => a.correct).length, wk.length) + '%' : '–'}</span><span class="muted sm">${wk.length} Qs</span></div>
    <div class="srow"><span class="sname">Month accuracy</span>${C.bar(pct(mo.filter(a => a.correct).length, mo.length) || 0, '#fbbf24')}<span class="sval">${mo.length ? pct(mo.filter(a => a.correct).length, mo.length) + '%' : '–'}</span><span class="muted sm">${mo.length} Qs</span></div></section>
  <section class="card"><h3>MCQ accuracy by week <span class="muted sm">(improvement over time)</span></h3><div class="chart">${chart}</div></section>
  <section class="card"><h3>Subject-wise</h3><div class="tblwrap"><table class="tbl"><thead><tr><th>Subject</th><th>MCQs</th><th>Right</th><th>Wrong</th><th>Accuracy</th><th>Written</th><th>Avg eval</th><th>MCQ mocks</th><th>7-day trend</th></tr></thead><tbody>${rows}</tbody></table></div>
    <p class="muted sm">Mock scores are shown under a subject only when the whole mock was from that subject.</p></section>
  <div class="grid">
    <section class="card"><h3>💪 Strongest topics</h3>${tl(strong, x => `<div class="opt"><span class="grow">${esc(tName(x.tp))}</span><b class="ok-t">${x.p}%</b><span class="muted sm">${x.n} Qs</span></div>`)}</section>
    <section class="card"><h3>🎯 Weakest topics</h3>${tl(weak, x => `<div class="opt"><span class="grow">${esc(tName(x.tp))}</span><b class="bad-t">${x.p}%</b><span class="muted sm">${x.n} Qs</span></div>`)}</section>
  </div>
  <section class="card"><h3>🔁 Topics with repeated mistakes</h3>${Object.keys(repeatTopics).length ? Object.entries(repeatTopics).map(([tp, c]) => `<div class="opt"><span class="grow">${esc(tName(tp))}</span><span class="muted sm">${c} question(s) wrong 2+ times</span></div>`).join('') : '<p class="muted sm">None yet.</p>'}</section>
  <section class="card"><h3>📭 Topics with no practice yet <span class="muted sm">${noPractice.length} of ${topicIds.length}</span></h3><div class="sm muted">${noPractice.map(tp => esc(tName(tp))).join(' · ')}</div></section>
  <section class="card"><h3>Unit status across all ${subs.length} active subjects</h3><div class="sm">${Object.entries(L.STATUS).map(([k, v]) => `<span class="pill st-${k}" style="margin:3px">${v}: ${levels[k] || 0}</span>`).join('')}</div></section>`;
}

// ---------- actions ----------
export async function revisionAction(act, el) {
  if (act === 'rev-start') { C.startUnitTimer(el.dataset.id, 'revision'); return true; }
  if (act === 'rev-log') { C.logRevision(el.dataset.id); return true; }
  if (act === 'rev-mcq') {
    const tp = el.dataset.topic;
    const last = {}; for (const a of P.attempts) if (!last[a.qid] || a.ts > last[a.qid].ts) last[a.qid] = a;
    const ids = Object.values(last).filter(a => !a.correct && (!tp || a.topic === tp)).map(a => a.qid);
    localStorage.setItem('css-mcq-session', JSON.stringify({ id: C.uid(), title: 'Revision: mistakes', ids, i: 0, answers: {}, started: Date.now(), finished: false }));
    location.hash = '#/mcq'; return true;
  }
  return false;
}
