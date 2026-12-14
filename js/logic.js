// Pure logic: dates, daily planner, achievement %, streaks, XP, badges.
// No UI and no storage here, so it can be tested on its own.


// ---------- dates (local time, YYYY-MM-DD) ----------
export const ymd = (d = new Date()) => {
  const z = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
};
export const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return ymd(d); };
export const daysBetween = (a, b) => Math.round((parse(b) - parse(a)) / 86400000);
export const weekStart = s => { const d = parse(s); const wd = (d.getDay() + 6) % 7; d.setDate(d.getDate() - wd); return ymd(d); };
export const monthStart = s => s.slice(0, 8) + '01';

// ---------- statuses ----------
export const STATUS = {
  not: 'Not Started', learning: 'Learning', done: 'Practiced',
  due: 'Ready for Revision', improve: 'Needs Improvement', passed: 'Completed', mastered: 'Completed',
};
// Statuses the user may set by hand. "Mastered" is earned only through tests
// (Stage 2 practice), never by opening a unit or spending time on it.
export const MANUAL_STATUSES = ['not', 'learning', 'done', 'improve', 'passed'];
// Studied / Revision Due / Test Passed / Mastered all count as syllabus covered.
export const isCovered = p => p && (p.status === 'done' || p.status === 'passed' || p.status === 'mastered');
export function effectiveStatus(p, today) {
  if (!p) return 'not';
  if (['done', 'passed', 'mastered'].includes(p.status) && p.nextRev && p.nextRev <= today) return 'due';
  return p.status;
}
export const REV_GAPS = [1, 3, 7, 21, 45]; // days after completion / each revision

// ---------- settings ----------
export const DEFAULT_SETTINGS = {
  id: 'settings', dailyMinutes: 300, streakMin: 30, firstPassDays: 180,
  startDate: null, name: '', examLabel: 'CE-2028',
  // Stage 2 (M1): per-subject daily minutes; breaks are NOT included.
  finalized: [],                 // optional subject codes the user finalized
  hours: { ESSAY: 120, PRECIS: 120, GSA: 120, CA: 120, PA: 120, IS: 120, CS: 120 },
  newsMin: 30, vocabMin: 30, revisionMin: 30,
  countNewsAsCA: false,          // newspaper time counts toward Current Affairs only if true
  passPct: 70,                   // test score that marks a unit "Test Passed"
  masteryPct: 85, masteryTests: 2, // Mastered = this score on this many separate tests
};

export function plannedMinutes(settings, subjects) {
  let t = 0;
  for (const s of subjects) t += settings.hours?.[s.id] ?? 0;
  return t + (settings.newsMin || 0) + (settings.vocabMin || 0) + (settings.revisionMin || 0);
}

// ---------- planner ----------

function nextUnit(subject, units, prog) {
  const list = units.filter(u => u.subject === subject);
  const cont = list.find(u => ['learning', 'improve'].includes(prog[u.id]?.status));
  if (cont) return cont;
  return list.find(u => !prog[u.id] || prog[u.id].status === 'not') || null;
}

export function subjectMinutes(sessions) {
  const m = {};
  for (const s of sessions) if (s.subject) m[s.subject] = (m[s.subject] || 0) + s.minutes;
  return m;
}

export function buildPlan(date, settings, units, prog, sessions, subjects) {
  const tasks = [];
  const add = (key, kind, subject, unit, title, planned) => {
    if (planned > 0) tasks.push({ id: `${date}-${key}`, kind, subject, unitId: unit ? unit.id : null, title, planned, done: false, doneMinutes: 0 });
  };
  // 1) One block per active subject, with the user's own daily minutes
  for (const s of subjects) {
    const mins = settings.hours?.[s.id] ?? 0;
    if (!mins) continue;
    const u = nextUnit(s.id, units, prog);
    if (u) add(s.id, 'learn', s.id, u, u.title, mins);
    else add(s.id, 'practice', s.id, null, `${s.name}: past-paper / revision practice`, mins);
  }
  // 2) Newspaper (separate; not counted toward Current Affairs unless chosen)
  add('news', 'news', settings.countNewsAsCA ? 'CA' : null, null, 'Read a newspaper & note current-affairs points', settings.newsMin || 0);
  // 3) Vocabulary practice (separate)
  add('vocab', 'vocab', null, null, 'Vocabulary practice: learn and revise new words', settings.vocabMin || 0);
  // 4) Revision (spaced repetition) — oldest due first
  // Weak units (failed tests) come first, then oldest due revisions
  const weak = units.filter(u => prog[u.id]?.status === 'improve' && (!prog[u.id].nextRev || prog[u.id].nextRev <= date))
    .sort((a, b) => (prog[a.id].lastTestPct ?? 100) - (prog[b.id].lastTestPct ?? 100));
  const due = units.filter(u => effectiveStatus(prog[u.id], date) === 'due')
    .sort((a, b) => (prog[a.id].nextRev || '').localeCompare(prog[b.id].nextRev || ''));
  const pick = weak[0] || due[0];
  if (pick) add('rev', 'revision', pick.subject, pick, (weak[0] ? 'Revise weak topic: ' : 'Revise: ') + pick.title, settings.revisionMin || 0);
  else add('rev', 'review', null, null, "Review today's notes", settings.revisionMin || 0);
  return { id: date, target: tasks.reduce((a, t) => a + t.planned, 0), tasks, missed: false };
}

export const missedPlan = (date, settings, subjects) => ({
  id: date, target: plannedMinutes(settings, subjects), tasks: [], missed: true,
  plannedTotal: plannedMinutes(settings, subjects),
});

// ---------- achievement % (from completed tasks only) ----------
export function planTotals(plan) {
  if (!plan) return { planned: 0, done: 0 };
  if (plan.missed && !plan.tasks.length) return { planned: plan.plannedTotal || 0, done: 0 };
  let planned = 0, done = 0;
  for (const t of plan.tasks) { planned += t.planned; if (t.done) done += Math.min(t.doneMinutes, t.planned); }
  return { planned, done };
}
export const pct = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : 0);

export function periodPct(plans, from, to) {
  let P = 0, D = 0;
  for (const p of plans) if (p.id >= from && p.id <= to) { const t = planTotals(p); P += t.planned; D += t.done; }
  return { planned: P, done: D, pct: pct(D, P) };
}

// ---------- syllabus completion (by official marks weight) ----------
export function syllabusCompletion(units, prog) {
  const by = {};
  let tot = 0, cov = 0;
  for (const u of units) {
    by[u.subject] ||= { total: 0, covered: 0, units: 0, done: 0 };
    by[u.subject].total += u.weight; by[u.subject].units++; tot += u.weight;
    if (isCovered(prog[u.id])) { by[u.subject].covered += u.weight; by[u.subject].done++; cov += u.weight; }
  }
  for (const k in by) by[k].pct = pct(by[k].covered, by[k].total);
  return { pct: pct(cov, tot), by };
}

// Where the syllabus SHOULD be today if the first pass is spread evenly
export function plannedSyllabusPct(settings, today) {
  if (!settings.startDate) return 0;
  const el = daysBetween(settings.startDate, today) + 1;
  return Math.min(100, pct(el, settings.firstPassDays));
}

// ---------- streaks (real study minutes, not app opens) ----------
export function dailyMinutes(sessions) {
  const m = {};
  for (const s of sessions) m[s.date] = (m[s.date] || 0) + s.minutes;
  return m;
}
export function streaks(sessions, today, min) {
  const m = dailyMinutes(sessions);
  const ok = d => (m[d] || 0) >= min;
  let cur = 0, d = ok(today) ? today : addDays(today, -1);
  while (ok(d)) { cur++; d = addDays(d, -1); }
  const days = Object.keys(m).filter(ok).sort();
  let best = 0, run = 0, prev = null;
  for (const x of days) { run = prev && daysBetween(prev, x) === 1 ? run + 1 : 1; best = Math.max(best, run); prev = x; }
  return { current: cur, best: Math.max(best, cur), todayDone: ok(today), todayMinutes: m[today] || 0 };
}

// ---------- XP, levels, badges ----------
export function xpOf(sessions, prog) {
  let xp = 0;
  for (const s of sessions) xp += s.minutes;
  for (const id in prog) {
    const p = prog[id];
    if (isCovered(p)) xp += 25;
    xp += 10 * (p.revStage || 0);
  }
  return xp;
}
export const LEVEL_XP = 300;
export const levelOf = xp => ({ level: Math.floor(xp / LEVEL_XP) + 1, into: xp % LEVEL_XP, need: LEVEL_XP });
export const LEVEL_TITLES = ['Aspirant', 'Reader', 'Scholar', 'Analyst', 'Strategist', 'Officer Cadet', 'Probationer', 'Section Officer', 'Deputy Secretary', 'Commissioner'];
export const levelTitle = l => LEVEL_TITLES[Math.min(LEVEL_TITLES.length - 1, Math.floor((l - 1) / 3))];

export function badges(ctx) {
  const { sessions, prog, streak, comp, plans } = ctx;
  const totalMin = sessions.reduce((a, s) => a + s.minutes, 0);
  const covered = Object.values(prog).filter(isCovered).length;
  const revs = Object.values(prog).reduce((a, p) => a + (p.revStage || 0), 0);
  const fullDays = plans.filter(p => { const t = planTotals(p); return t.planned && t.done >= t.planned; }).length;
  const anySubj50 = Object.values(comp.by).some(b => b.pct >= 50);
  const anySubj100 = Object.values(comp.by).some(b => b.pct >= 100);
  return [
    { id: 'first', icon: '🌱', name: 'First Step', desc: 'Log your first study session', got: sessions.length > 0 },
    { id: 's3', icon: '🔥', name: 'On Fire', desc: '3-day study streak', got: streak.best >= 3 },
    { id: 's7', icon: '⚡', name: 'Week Warrior', desc: '7-day study streak', got: streak.best >= 7 },
    { id: 's30', icon: '🏆', name: 'Unbreakable', desc: '30-day study streak', got: streak.best >= 30 },
    { id: 'h10', icon: '⏱️', name: '10 Hours', desc: 'Study 10 hours in total', got: totalMin >= 600 },
    { id: 'h100', icon: '💎', name: 'Century', desc: 'Study 100 hours in total', got: totalMin >= 6000 },
    { id: 'u1', icon: '✅', name: 'Topic Down', desc: 'Complete your first syllabus unit', got: covered >= 1 },
    { id: 'u25', icon: '📚', name: 'Bookworm', desc: 'Complete 25 syllabus units', got: covered >= 25 },
    { id: 'r10', icon: '🔁', name: 'Memory Builder', desc: 'Do 10 revisions', got: revs >= 10 },
    { id: 'full', icon: '🎯', name: 'Perfect Day', desc: "Finish 100% of a day's plan", got: fullDays >= 1 },
    { id: 'half', icon: '🌓', name: 'Halfway', desc: 'Reach 50% in any subject', got: anySubj50 },
    { id: 'sub', icon: '🎓', name: 'Subject Master', desc: 'Finish a whole subject', got: anySubj100 },
  ];
}
