import { groupsOf } from './groups.js?v=41';
// Stage 2 (Mentor) — 6-month roadmap, daily planner v2, mentor guidance, test schedule.
// Deterministic (works without AI or internet). Estimates are labelled as estimates.
import * as L from './logic.js?v=41';

export const TARGET_DAYS = 180;      // main target: 100% compulsory, 80% Computer Science
export const CS_MAIN_PCT = 80;
export const CS_FULL_DAYS = 210;     // remaining 20% of CS in the following month
const COMPULSORY_IDS = ['ESSAY', 'PRECIS', 'GSA', 'CA', 'PA', 'IS'];

// ---------- calendar ----------
export const isSunday = d => L.parse(d).getDay() === 0;
export const isMonthEnd = d => L.addDays(d, 1).slice(8) === '01';
export const dayType = d => (isMonthEnd(d) ? 'monthly' : isSunday(d) ? 'weekly' : 'study');
export function studyDays(from, to) { let n = 0; for (let d = from; d <= to; d = L.addDays(d, 1)) if (dayType(d) === 'study') n++; return n; }
export const targetEnd = st => L.addDays(st.startDate, TARGET_DAYS - 1);

// ---------- roadmap ----------
// For each subject: hours done (by unit weight), remaining hours, required pace and status.
export function roadmap(st, units, prog, today) {
  const end = targetEnd(st), csEnd = L.addDays(st.startDate, CS_FULL_DAYS - 1);
  const out = {};
  const subjects = [...new Set(units.map(u => u.subject))];
  for (const s of subjects) {
    const list = units.filter(u => u.subject === s);
    const total = list.reduce((a, u) => a + u.estHours, 0);
    const doneH = list.filter(u => L.isCovered(prog[u.id])).reduce((a, u) => a + u.estHours, 0);
    const isCS = !COMPULSORY_IDS.includes(s);
    const goalPct = isCS ? CS_MAIN_PCT : 100;
    const goalH = total * goalPct / 100;
    const allDays = studyDays(st.startDate, end);
    const elapsed = today < st.startDate ? 0 : studyDays(st.startDate, L.addDays(today, -1));
    const left = Math.max(0, allDays - elapsed);
    const daily = (st.hours?.[s] || 0) / 60;
    const remainingH = Math.max(0, goalH - doneH);
    const pace = left ? remainingH / left : remainingH;           // hours/day needed from now
    const expectedPct = allDays ? Math.min(goalPct, goalPct * elapsed / allDays) : goalPct;
    const actualPct = total ? doneH / total * 100 : 0;
    const diff = actualPct - expectedPct;
    const status = diff >= 5 ? 'ahead' : diff >= -3 ? 'on' : 'behind';
    const daysOff = Math.round(Math.abs(diff) / 100 * total / Math.max(daily, 0.25));
    let recovery = '';
    if (daily <= 0) recovery = 'No daily time is set for this subject in Settings.';
    else if (pace > daily * 1.05) recovery = `Needs about ${Math.ceil(pace * 60)} min/day to reach ${goalPct}% by ${end}, but ${Math.round(daily * 60)} min/day is planned. Add ${Math.ceil((pace - daily) * 60)} min/day, or accept finishing about ${Math.ceil(remainingH / daily) - left} study days later.`;
    out[s] = { total, doneH, goalPct, actualPct, expectedPct, status, daysOff, pace, daily, left, recovery, end: isCS ? end : end, csEnd: isCS ? csEnd : null };
  }
  return out;
}

// Forward schedule of remaining units, week by week (recomputed every day, so missed
// days never pile up — later weeks simply move).
export function forwardSchedule(st, units, prog, today) {
  const weeks = {}; // weekStart -> subject -> [unit]
  const nextStudy = d => { while (dayType(d) !== 'study') d = L.addDays(d, 1); return d; };
  for (const s of [...new Set(units.map(u => u.subject))]) {
    const daily = (st.hours?.[s] || 0) / 60; if (!daily) continue;
    let d = nextStudy(today), left = daily;
    for (const u of units.filter(x => x.subject === s && !L.isCovered(prog[x.id]))) {
      let need = Math.max(0.5, u.estHours);
      while (need > 1e-9) {
        if (left <= 1e-9) { d = nextStudy(L.addDays(d, 1)); left = daily; }
        const take = Math.min(left, need); need -= take; left -= take;
      }
      ((weeks[L.weekStart(d)] ||= {})[s] ||= []).push(u);
    }
  }
  return weeks;
}

// ---------- mentor guidance ----------
const T = {
  ESSAY: { how: 'Essay skill', steps: [['Read the skill note and one model example', .2], ['Interpret the past-paper topic: key words, what it really asks', .15], ['Brainstorm points for and against', .15], ['Write the thesis statement and outline', .25], ['Write the planned part (intro / one body paragraph / conclusion)', .25]], done: 'Outline and the practice part are saved (Learn & Practice → Written).' },
  PRECIS: { steps: [['Learn the rule with simple examples', .25], ['Note common mistakes', .1], ['Do the exercise (10–15 items)', .35], ['Check answers and correct mistakes', .15], ['Try one past-paper item on this skill', .15]], done: 'Exercise done, mistakes corrected, past-paper item attempted.' },
  GSA: { steps: [['Understand the concept (book / your notes)', .3], ['Learn key terms, facts and any formula', .2], ['Go through solved examples', .15], ['Practice MCQs / numericals', .25], ['Make a 5-line summary card', .1]], done: 'Summary card made and topic test passed.' },
  CA: { steps: [['Background of the issue', .15], ['Causes and stakeholders', .15], ['Political, economic and social impacts', .15], ["Pakistan's perspective", .15], ['International perspective', .1], ['Possible solutions and your critical view', .1], ['Write an exam outline', .2]], done: 'Outline saved with at least 3 facts (with source and date).' },
  PA: { steps: [['Historical background', .2], ['Key events / developments — make a timeline', .25], ['Main issues and analysis', .2], ['Write an exam outline', .2], ['Attempt one past-paper style question (outline)', .15]], done: 'Timeline and outline saved; one question attempted.' },
  IS: { steps: [['Read the concept with Quran / Sunnah references', .25], ['Examples from Sirah / early Islamic history', .2], ['Contemporary relevance', .15], ['Write an exam outline', .25], ['Revise key references', .15]], done: 'Outline with references saved; topic test passed.' },
  CS: { steps: [['Understand the concept', .3], ['Diagram / worked example', .2], ['Solve problems / write small code or steps', .25], ['MCQ practice', .15], ['Short notes', .1]], done: 'Notes made and topic test passed.' },
};
const ESSAY_LADDER = ['Topic interpretation', 'Brainstorming', 'Thesis statement', 'Essay outline', 'Introduction', 'Argument development', 'Paragraph structure', 'Evidence and examples', 'Conclusion', 'Full essay (timed)'];

function splitSteps(tpl, minutes) {
  const out = []; let used = 0;
  tpl.forEach(([t, f], i) => {
    const m = i === tpl.length - 1 ? minutes - used : Math.max(5, Math.round(minutes * f / 5) * 5);
    used += m; out.push({ t, m });
    if (used >= 60 * (out.filter(x => x.brk).length + 1) && i < tpl.length - 1) out.push({ t: 'Short break', m: 10, brk: true });
  });
  return out;
}

// ctx: { pastQs(topicId) -> [{label, id}], mcqCount(topicId), libFor(topicId) -> [{name,id}], essaySessions }
export function guide(task, unit, subject, ctx) {
  const s = subject.id, tpl = T[s] || T.GSA, min = task.planned;
  const g = { learn: '', why: '', steps: [], resources: [], practice: '', done: tpl.done };
  if (task.kind === 'weeklytest' || task.kind === 'monthlytest') {
    const big = task.kind === 'monthlytest';
    g.learn = big ? `Monthly test for ${subject.name}: everything you studied this month.` : `Weekly review for ${subject.name}: topics from the last 7 days.`;
    g.why = 'Regular testing shows what you really remember and moves weak topics to revision.';
    g.steps = splitSteps(big ? [['Quick revision of the month\'s notes', .3], ['Monthly test (timed)', .5], ['Review mistakes and update notes', .2]] : [['Revise this week\'s notes and outlines', .45], ['Weekly test', .35], ['Review mistakes', .2]], min);
    g.practice = big ? 'Monthly test' : 'Weekly test';
    g.done = 'Test submitted and mistakes reviewed.';
    return g;
  }
  if (!unit) { g.learn = task.title; g.steps = splitSteps([['Past-paper practice', .7], ['Review', .3]], min); return g; }
  g.learn = unit.title + (unit.title !== unit.topic ? ` (part of: ${unit.topic})` : '');
  const pq = ctx.pastQs(unit.topicId);
  g.why = `Official FPSC syllabus — ${unit.ref}. About ${unit.weight.toFixed(1)} of ${subject.marks} marks by syllabus share${pq.length ? `; linked to ${pq.length} past-paper question(s) (CSPs compilation, auto-linked)` : ''}.`;
  let steps = tpl.steps;
  if (s === 'ESSAY') { const skill = ESSAY_LADDER[ctx.essaySessions % ESSAY_LADDER.length]; g.learn = `Essay skill of the day: ${skill}. (${unit.title})`; steps = [[`Learn: ${skill} — read the guide, then ask the Mentor for an example`, .25], ...tpl.steps.slice(1)]; }
  g.steps = splitSteps(steps, min);
  if (task.revise) g.steps.unshift({ t: `Revision first: ${task.revise.title}`, m: 20, rev: task.revise.id });
  g.resources = [
    ...ctx.libFor(unit.topicId).map(f => ({ kind: 'lib', label: f.name, id: f.id })),
    ...pq.slice(0, 3).map(q => ({ kind: 'pp', label: q.label, id: q.id })),
  ];
  const n = ctx.mcqCount(unit.topicId);
  g.practice = n ? `Topic test: ${Math.min(10, n)} MCQs` : (pq.length ? `Outline one past-paper question` : 'Write a short answer outline (ask the Mentor for a question)');
  return g;
}

// ---------- daily plan v2 ----------
export function buildPlan2(date, st, units, prog, sessions, subjects) {
  const type = dayType(date);
  const tasks = [];
  const add = t => { if (t.planned > 0) tasks.push({ done: false, doneMinutes: 0, steps: {}, ...t }); };
  const due = units.filter(u => ['due', 'improve'].includes(L.effectiveStatus(prog[u.id], date)))
    .sort((a, b) => (prog[a.id].status === 'improve' ? -1 : 0) - (prog[b.id].status === 'improve' ? -1 : 0) || (prog[a.id].nextRev || '').localeCompare(prog[b.id].nextRev || ''));
  // Related-topic groups: once any topic of a group is started, its other
  // not-started topics are picked first, so related topics are studied together.
  const focus = new Set();
  for (const u of units) { const p = prog[u.id]; if (p && p.status !== 'not') for (const g of groupsOf(u.id)) for (const x of g.units) focus.add(x); }
  for (const s of subjects) {
    const mins = st.hours?.[s.id] ?? 0; if (!mins) continue;
    if (type !== 'study') {
      add({ id: `${date}-${s.id}`, kind: type === 'monthly' ? 'monthlytest' : 'weeklytest', subject: s.id, unitId: null, title: `${type === 'monthly' ? 'Monthly test' : 'Weekly review + test'}: ${s.name}`, planned: mins });
      continue;
    }
    const list = units.filter(u => u.subject === s.id);
    const fresh = u => !prog[u.id] || prog[u.id].status === 'not';
    const next = list.find(u => prog[u.id]?.status === 'learning') || list.find(u => fresh(u) && focus.has(u.id)) || list.find(fresh);
    const rev = due.find(u => u.subject === s.id);
    if (next) add({ id: `${date}-${s.id}`, kind: 'learn', subject: s.id, unitId: next.id, title: next.title, planned: mins, revise: rev ? { id: rev.id, title: rev.title } : null });
    else add({ id: `${date}-${s.id}`, kind: 'practice', subject: s.id, unitId: rev?.id || null, title: `${s.name}: revision and past-paper practice`, planned: mins });
  }
  add({ id: `${date}-news`, kind: 'news', subject: st.countNewsAsCA ? 'CA' : null, unitId: null, title: "Today's reading: newspaper and articles", planned: st.newsMin || 0 });
  add({ id: `${date}-vocab`, kind: 'vocab', subject: null, unitId: null, title: 'Vocabulary practice', planned: st.vocabMin || 0 });
  if (st.revisionMin) {
    const r = due[0];
    add({ id: `${date}-rev`, kind: r ? 'revision' : 'review', subject: r?.subject || null, unitId: r?.id || null, title: r ? 'Extra revision: ' + r.title : "Review today's notes", planned: st.revisionMin });
  }
  return { id: date, v: 2, type, target: tasks.reduce((a, t) => a + t.planned, 0), tasks, missed: false };
}

// Topics studied in a period (for weekly / monthly tests)
export function topicsStudied(sessions, units, subject, from, to) {
  const ids = new Set(sessions.filter(x => x.subject === subject && x.unitId && x.date >= from && x.date <= to).map(x => x.unitId));
  return [...new Set(units.filter(u => ids.has(u.id)).map(u => u.topicId))];
}

// Status labels used by the new interface (stored values are unchanged).
export const LABEL = { not: 'Not Started', learning: 'Learning', done: 'Practiced', due: 'Ready for Revision', improve: 'Needs Improvement', passed: 'Completed', mastered: 'Completed' };
