import { COMPULSORY, OPTIONAL, OPTIONAL_GROUPS, EXAM_NOTES, SOURCE, buildUnits } from './data.js';
import { db, requestPersistence } from './db.js';
import * as L from './logic.js';
import * as Sync from './sync.js';

// ======================= state =======================
const UNITS = buildUnits();
const UNIT = Object.fromEntries(UNITS.map(u => [u.id, u]));
const SUBJ = Object.fromEntries(COMPULSORY.map(s => [s.id, s]));
const S = { settings: null, prog: {}, sessions: [], plans: {}, notes: {} };
const today = () => L.ymd();
const $ = (q, el = document) => el.querySelector(q);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
const fmtMin = m => { m = Math.round(m); const h = Math.floor(m / 60); return h ? `${h}h ${m % 60}m` : `${m}m`; };

async function loadAll() {
  S.settings = { ...L.DEFAULT_SETTINGS, ...((await db.get('meta', 'settings')) || {}) };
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
  // Days between start and yesterday with no plan count as missed days (0% done)
  const t = today();
  for (let d = S.settings.startDate; d < t; d = L.addDays(d, 1)) {
    if (!S.plans[d]) { const p = L.missedPlan(d, S.settings); S.plans[d] = await db.put('plans', p); }
  }
  if (!S.plans[t] || (S.plans[t].missed && !S.plans[t].tasks.length)) {
    const p = L.buildPlan(t, S.settings, UNITS, S.prog, S.sessions);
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
  let xpMsg = `+${minutes} XP`;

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
      xpMsg += ' · +10 revision';
    } else {
      if (p.status === 'not') p.status = 'learning';
      if (finishedUnit) { p.status = 'done'; p.completedAt = t; p.revStage = 0; p.nextRev = L.addDays(t, L.REV_GAPS[0]); xpMsg += ' · +25 unit done'; celebrate(); }
    }
    S.prog[unitId] = await db.put('progress', p);
  }
  toast(`✨ Saved ${fmtMin(minutes)} — ${xpMsg}`);
  Sync.scheduleSync();
  render();
}

function openFinishDialog(info, minutesDefault, fromTimer) {
  const u = info.unitId ? UNIT[info.unitId] : null;
  const canFinishUnit = u && info.kind !== 'revision';
  modal(`<h3>Save study time</h3>
    <p class="muted">${esc(info.title)}</p>
    <label class="field">Minutes actually studied
      <input type="number" id="f-min" min="1" max="600" value="${Math.max(1, Math.round(minutesDefault))}"></label>
    ${fromTimer ? '' : '<p class="hint">Enter only the real time you studied — your streak and percentages depend on it.</p>'}
    ${canFinishUnit ? `<label class="check"><input type="checkbox" id="f-fin"> I have finished this unit (mark <b>Completed</b> and schedule revision)</label>` : ''}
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
  const colors = ['#a78bfa', '#34d399', '#fbbf24', '#f472b6', '#22d3ee'];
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
const OPEN = new Set(); // topics the user has expanded (kept open across re-renders)
document.addEventListener('toggle', e => { const d = e.target; if (d.dataset && d.dataset.topic) d.open ? OPEN.add(d.dataset.topic) : OPEN.delete(d.dataset.topic); }, true);

views.today = () => {
  const C = computed(), plan = S.plans[C.t];
  const name = S.settings.name ? `, ${esc(S.settings.name)}` : '';
  const hr = new Date().getHours();
  const greet = hr < 12 ? 'Good morning' : hr < 17 ? 'Good afternoon' : 'Good evening';
  const running = timer.get();
  const taskHtml = plan.tasks.map(tk => {
    const s = tk.subject ? SUBJ[tk.subject] : null;
    const kindLbl = { learn: 'Learn', revision: 'Revision', news: 'Daily habit · supplementary', review: 'Review', practice: 'Practice' }[tk.kind];
    const isRun = running && running.taskId === tk.id;
    return `<div class="task ${tk.done ? 'done' : ''}" style="--c:${s ? s.color : '#94a3b8'}">
      <div class="task-icon">${s ? s.icon : '🧠'}</div>
      <div class="task-main">
        <div class="task-meta">${s ? esc(s.short) : 'General'} · ${kindLbl} · ${fmtMin(tk.planned)}</div>
        <div class="task-title">${esc(tk.title)}</div>
        ${tk.unitId ? `<div class="task-ref">${esc(UNIT[tk.unitId].ref)}</div>` : ''}
        ${tk.done ? `<div class="task-ok">✓ ${fmtMin(tk.doneMinutes)} studied</div>` : ''}
      </div>
      <div class="task-act">
        ${tk.done ? `<button class="btn ghost sm" data-act="task-more" data-id="${tk.id}" title="Add more time">＋</button>`
        : isRun ? '<span class="pill live">Running</span>'
        : `<button class="btn primary sm" data-act="task-start" data-id="${tk.id}">▶ Start</button>
           <button class="btn ghost sm" data-act="task-done" data-id="${tk.id}" title="Already studied — enter time">✓</button>`}
      </div></div>`;
  }).join('');
  const doneCount = plan.tasks.filter(x => x.done).length;

  return `
  <section class="hero">
    <div>
      <div class="muted">${greet}${name} 👋</div>
      <h1>Today's mission</h1>
      <div class="muted">${new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })} · ${esc(S.settings.examLabel)} preparation</div>
    </div>
    <div class="streak ${C.streak.todayDone ? 'lit' : ''}">
      <div class="flame">🔥</div><div><b>${C.streak.current}</b> day streak</div>
      <div class="muted sm">${C.streak.todayDone ? 'Today counted ✓' : `${fmtMin(Math.max(0, S.settings.streakMin - C.streak.todayMinutes))} more study to keep it`}</div>
    </div>
  </section>

  <section class="card level">
    <div class="lvl-badge">Lv ${C.lvl.level}</div>
    <div class="grow"><div class="row between"><b>${L.levelTitle(C.lvl.level)}</b><span class="muted sm">${C.lvl.into} / ${C.lvl.need} XP</span></div>
    ${bar(C.lvl.into / C.lvl.need * 100, 'linear-gradient(90deg,#a78bfa,#f472b6)')}</div>
  </section>

  <section class="rings card">
    ${ring(C.day.pct, 'Today', `${fmtMin(C.day.done)} / ${fmtMin(C.day.planned)}`, '#a78bfa')}
    ${ring(C.week.pct, 'This week', `${fmtMin(C.week.done)} / ${fmtMin(C.week.planned)}`, '#34d399')}
    ${ring(C.month.pct, 'This month', `${fmtMin(C.month.done)} / ${fmtMin(C.month.planned)}`, '#fbbf24')}
    ${ring(C.comp.pct, 'Syllabus', `target ${C.target}%`, '#22d3ee')}
  </section>

  <section>
    <div class="row between"><h2>Today's plan <span class="muted sm">${doneCount}/${plan.tasks.length} done</span></h2>
      <div class="row gap"><button class="btn ghost sm" data-act="log-open">＋ Log other study</button>
      <button class="btn ghost sm" data-act="replan" title="Rebuild unfinished tasks">↻ Re-plan</button></div></div>
    <div class="tasks">${taskHtml}</div>
    <p class="hint">Percentages count only time you mark as studied on planned tasks. The plan uses ${fmtMin(Math.round(S.settings.dailyMinutes * 0.9))} of your ${fmtMin(S.settings.dailyMinutes)} — the rest is break time.</p>
  </section>`;
};

views.syllabus = () => {
  const C = computed();
  const cards = COMPULSORY.map(s => {
    const b = C.comp.by[s.id];
    return `<a class="subj card" href="#/subject/${s.id}" style="--c:${s.color}">
      <div class="subj-top"><span class="subj-icon">${s.icon}</span><span class="pill">Active · ${s.marks} marks</span></div>
      <h3>${esc(s.name)}</h3>
      <div class="muted sm">${b.done}/${b.units} units · est. ${s.estHours}h</div>
      ${bar(b.pct, s.color)}<div class="row between sm"><span>${b.pct}% complete</span><span class="muted">Difficulty: ${s.difficulty}</span></div></a>`;
  }).join('');
  return `<h1>Syllabus</h1>
    <p class="muted">6 compulsory subjects are active. Source: ${esc(SOURCE)}.</p>
    <div class="grid">${cards}</div>
    <section class="card"><h3>Optional subjects</h3><p class="muted">All 45 optional subjects are in <b>Exploring</b>. None are counted in your plan or progress until you finalize them.</p>
    <a class="btn ghost" href="#/optional">Explore optional subjects →</a></section>`;
};

views.subject = (id) => {
  const s = SUBJ[id]; if (!s) return views.syllabus();
  const C = computed(), b = C.comp.by[id], t = C.t;
  const topics = s.topics.map(tp => {
    const us = UNITS.filter(u => u.topicId === tp.id);
    const cov = us.filter(u => L.isCovered(S.prog[u.id])).length;
    const rows = us.map(u => {
      const p = S.prog[u.id], st = L.effectiveStatus(p, t);
      const hasNote = S.notes[u.id]?.text;
      return `<div class="unit">
        <div class="unit-main"><div class="unit-title">${esc(u.title)}</div>
          <div class="unit-meta">${u.weight.toFixed(1)} marks${u.weightSource !== 'official' ? '*' : ''} · est. ${u.estHours}h · studied ${fmtMin(p?.minutes || 0)}${p?.nextRev && L.isCovered(p) ? ` · next revision ${p.nextRev}` : ''}</div></div>
        <div class="unit-act">${statusPill(st)}
          <select data-act="set-status" data-id="${u.id}" aria-label="Change status">
            ${Object.entries(L.STATUS).filter(([k]) => k !== 'due').map(([k, v]) => `<option value="${k}" ${p?.status === k || (!p && k === 'not') ? 'selected' : ''}>${v}</option>`).join('')}
          </select>
          <button class="btn ghost sm" data-act="unit-start" data-id="${u.id}" title="Study now">▶</button>
          <button class="btn ghost sm ${hasNote ? 'has' : ''}" data-act="note" data-id="${u.id}" title="Notes">📝</button></div></div>`;
    }).join('');
    return `<details class="topic card" data-topic="${tp.id}" ${OPEN.has(tp.id) ? 'open' : ''}><summary>
      <span class="ref">${esc(tp.ref)}</span><span class="grow">${esc(tp.title)}</span>
      <span class="muted sm">${cov}/${us.length}${tp.marks != null ? ` · ${tp.marks} marks` : ''}</span></summary>${rows}</details>`;
  }).join('');
  return `<a href="#/syllabus" class="back">← Syllabus</a>
    <section class="hero" style="--c:${s.color}"><div><h1>${s.icon} ${esc(s.name)}</h1>
    <div class="muted">${esc(s.intro)}</div><div class="muted sm">Official reference: FPSC CE-2016 syllabus ${s.pages}</div></div>
    ${ring(b.pct, 'Complete', `${b.done}/${b.units} units`, s.color)}</section>
    ${topics}
    <p class="hint">* FPSC gives no separate marks for this part, so marks are shared equally (GSA: Part-I 60 marks over units I–V, Part-II 40 over VI–VIII). Difficulty and hours are study estimates, not FPSC data.</p>`;
};

views.progress = () => {
  const C = computed();
  const dm = L.dailyMinutes(S.sessions);
  const days = []; for (let i = 13; i >= 0; i--) days.push(L.addDays(C.t, -i));
  const maxM = Math.max(S.settings.dailyMinutes, ...days.map(d => dm[d] || 0));
  const chart = days.map(d => {
    const m = dm[d] || 0, pl = L.planTotals(S.plans[d]);
    return `<div class="col" title="${d}: ${fmtMin(m)} studied"><div class="colbar" style="height:${(m / maxM) * 100}%"></div><span>${L.parse(d).toLocaleDateString(undefined, { weekday: 'narrow' })}</span><em>${pl.planned ? L.pct(pl.done, pl.planned) + '%' : ''}</em></div>`;
  }).join('');
  const cal = []; const start = L.weekStart(L.addDays(C.t, -34));
  for (let d = start; d <= C.t; d = L.addDays(d, 1)) {
    const m = dm[d] || 0; const lv = m === 0 ? 0 : m < S.settings.streakMin ? 1 : m < 150 ? 2 : m < 240 ? 3 : 4;
    cal.push(`<i class="hm l${lv}" title="${d}: ${fmtMin(m)}"></i>`);
  }
  const subj = COMPULSORY.map(s => {
    const b = C.comp.by[s.id]; const mins = L.subjectMinutes(S.sessions)[s.id] || 0;
    return `<div class="srow"><span class="sname">${s.icon} ${esc(s.short)}</span>${bar(b.pct, s.color)}<span class="sval">${b.pct}%</span><span class="muted sm">${fmtMin(mins)}</span></div>`;
  }).join('');
  const ranked = COMPULSORY.map(s => ({ s, p: C.comp.by[s.id].pct, h: (L.subjectMinutes(S.sessions)[s.id] || 0) / (s.estHours * 60) * 100 }));
  const started = S.sessions.length > 0;
  const weak = started ? [...ranked].sort((a, b) => a.p - b.p || a.h - b.h)[0] : null;
  const strong = started ? [...ranked].sort((a, b) => b.p - a.p || b.h - a.h)[0] : null;
  const bd = L.badges({ sessions: S.sessions, prog: S.prog, streak: C.streak, comp: C.comp, plans: C.plans });
  const statusCount = {}; for (const u of UNITS) { const st = L.effectiveStatus(S.prog[u.id], C.t); statusCount[st] = (statusCount[st] || 0) + 1; }
  return `<h1>Progress</h1>
    <section class="stats">
      <div class="card stat"><b>${C.comp.pct}%</b><span>Syllabus done</span><em>target today ${C.target}%</em></div>
      <div class="card stat"><b>${fmtMin(C.totalMin)}</b><span>Total studied</span><em>${S.sessions.length} sessions</em></div>
      <div class="card stat"><b>🔥 ${C.streak.current}</b><span>Current streak</span><em>best ${C.streak.best} days</em></div>
      <div class="card stat"><b>${C.xp}</b><span>XP · Level ${C.lvl.level}</span><em>${L.levelTitle(C.lvl.level)}</em></div>
    </section>
    <section class="card"><h3>Achievement</h3>
      <div class="srow"><span class="sname">Today</span>${bar(C.day.pct, '#a78bfa')}<span class="sval">${C.day.pct}%</span><span class="muted sm">${fmtMin(C.day.done)}/${fmtMin(C.day.planned)}</span></div>
      <div class="srow"><span class="sname">This week</span>${bar(C.week.pct, '#34d399')}<span class="sval">${C.week.pct}%</span><span class="muted sm">${fmtMin(C.week.done)}/${fmtMin(C.week.planned)}</span></div>
      <div class="srow"><span class="sname">This month</span>${bar(C.month.pct, '#fbbf24')}<span class="sval">${C.month.pct}%</span><span class="muted sm">${fmtMin(C.month.done)}/${fmtMin(C.month.planned)}</span></div>
    </section>
    <section class="card"><h3>Last 14 days <span class="muted sm">(bar = minutes studied, % = plan achieved)</span></h3><div class="chart">${chart}</div></section>
    <section class="card"><h3>Subject-wise completion <span class="muted sm">(weighted by official marks)</span></h3>${subj}
      ${started ? `<p class="sm">💪 Strongest: <b>${esc(strong.s.short)}</b> · 🎯 Needs most work: <b>${esc(weak.s.short)}</b></p>` : '<p class="muted sm">Strongest/weakest subjects appear after you start studying.</p>'}
      <p class="muted sm">Units: ${Object.entries(statusCount).map(([k, v]) => `${L.STATUS[k]} ${v}`).join(' · ')}</p></section>
    <section class="card"><h3>Study calendar</h3><div class="heat">${cal.join('')}</div>
      <div class="muted sm">A day counts for your streak at ${S.settings.streakMin}+ minutes of logged study.</div></section>
    <section class="card"><h3>Badges</h3><div class="badges">${bd.map(b => `<div class="badge ${b.got ? 'got' : ''}" title="${esc(b.desc)}"><div>${b.icon}</div><b>${b.name}</b><span>${b.desc}</span></div>`).join('')}</div></section>`;
};

views.optional = () => {
  const groups = OPTIONAL_GROUPS.map(g => {
    const subs = OPTIONAL.filter(o => o.group === g.group).map(o => `<div class="opt"><span class="code">${o.code}</span><span class="grow">${esc(o.name)}</span><span class="muted sm">${o.marks} marks</span><span class="pill st-explore">Exploring</span></div>`).join('');
    return `<section class="card"><h3>Group ${g.group}</h3><div class="muted sm">${esc(g.rule)}</div>${subs}</section>`;
  }).join('');
  return `<h1>Optional subjects</h1>
    <p class="muted">Official FPSC scheme: choose optional subjects totalling <b>600 marks</b>. All subjects stay in <b>Exploring</b> — they create no tasks, tests or percentages.</p>
    <div class="card note">🔒 <b>Finalizing comes in Stage 4</b> — with a comparison area, combination check against FPSC group rules, automatic syllabus import and timetable rebalancing. Your current progress will not be affected.</div>
    ${groups}
    <section class="card"><h3>FPSC exam notes</h3><ul>${EXAM_NOTES.map(n => `<li>${esc(n)}</li>`).join('')}</ul></section>`;
};

views.settings = () => {
  const st = S.settings, cfg = Sync.getConfig(), ss = Sync.syncState;
  const statusTxt = { off: 'Not set up', 'signed-out': 'Set up — please sign in', idle: `✓ Synced${ss.last ? ' at ' + ss.last.toLocaleTimeString() : ''}`, syncing: 'Syncing…', offline: 'Offline — will sync when internet returns', error: 'Error: ' + (ss.error || '') }[ss.status] || ss.status;
  return `<h1>Settings</h1>
  <section class="card"><h3>Your study plan</h3>
    <label class="field">Your name (optional)<input id="s-name" value="${esc(st.name)}" maxlength="40"></label>
    <label class="field">Daily study time (minutes)<input id="s-daily" type="number" min="60" max="720" step="15" value="${st.dailyMinutes}"></label>
    <label class="field">Minimum minutes for a streak day<input id="s-streak" type="number" min="10" max="240" step="5" value="${st.streakMin}"></label>
    <label class="field">Days for first full pass of compulsory syllabus<input id="s-pass" type="number" min="30" max="730" value="${st.firstPassDays}"></label>
    <label class="field">Target exam<input id="s-exam" value="${esc(st.examLabel)}" maxlength="20"></label>
    <div class="muted sm">Preparation started: ${st.startDate}</div>
    <div class="row end"><button class="btn primary" data-act="save-settings">Save settings</button></div></section>

  <section class="card"><h3>Cloud sync (phone ⇄ laptop)</h3>
    <div class="syncstatus">Status: <b id="sync-status">${esc(statusTxt)}</b></div>
    ${!cfg ? `<p class="muted sm">Optional and free. Follow "Part C" in the setup guide to get these two values from Supabase.</p>
      <label class="field">Supabase Project URL<input id="c-url" placeholder="https://xxxx.supabase.co"></label>
      <label class="field">Supabase anon public key<input id="c-key" placeholder="eyJhbGciOi..."></label>
      <div class="row end"><button class="btn primary" data-act="save-sync">Save sync settings</button></div>`
    : ss.user ? `<p>Signed in as <b>${esc(ss.user.email)}</b></p>
      <div class="row gap"><button class="btn primary" data-act="sync-now">↻ Sync now</button><button class="btn ghost" data-act="sign-out">Sign out</button><button class="btn ghost" data-act="sync-reset">Remove sync setup</button></div>`
    : `<label class="field">Email<input id="a-email" type="email" autocomplete="email"></label>
      <label class="field">Password (min 6 characters)<input id="a-pass" type="password" autocomplete="current-password"></label>
      <div class="row gap"><button class="btn primary" data-act="sign-in">Sign in</button><button class="btn ghost" data-act="sign-up">Create account</button><button class="btn ghost" data-act="sync-reset">Remove sync setup</button></div>
      <p class="hint">Use the same email and password on your phone and laptop.</p>`}
  </section>

  <section class="card"><h3>Backup</h3><p class="muted sm">Download a backup file of everything (progress, sessions, plans, notes). Keep it in Google Drive or email it to yourself.</p>
    <div class="row gap"><button class="btn ghost" data-act="export">⬇ Download backup</button>
    <label class="btn ghost">⬆ Restore backup<input type="file" id="imp" accept=".json" hidden></label></div></section>

  <section class="card"><h3>About</h3><p class="muted sm">CSS Prep · Stage 1. Syllabus: ${esc(SOURCE)}. ${UNITS.length} study units from 6 compulsory subjects. Data is stored on this device${cfg ? ' and in your Supabase account' : ''}.</p>
    <button class="btn danger sm" data-act="reset">Erase all data on this device</button></section>`;
};

// ======================= router & render =======================
function route() {
  const h = location.hash.replace(/^#\/?/, '') || 'today';
  const [name, arg] = h.split('/');
  return { name: views[name] ? name : 'today', arg };
}
function render() {
  const r = route();
  $('#view').innerHTML = views[r.name](r.arg);
  document.querySelectorAll('.nav a').forEach(a => a.classList.toggle('active', a.dataset.view === r.name || (r.name === 'subject' && a.dataset.view === 'syllabus')));
  renderTimerBar();
  const imp = $('#imp'); if (imp) imp.onchange = importBackup;
}
window.addEventListener('hashchange', () => { render(); window.scrollTo(0, 0); });

// ======================= actions =======================
const findTask = id => S.plans[id.slice(0, 10)]?.tasks.find(t => t.id === id);

document.addEventListener('click', async e => {
  const el = e.target.closest('[data-act]'); if (!el) return;
  const act = el.dataset.act, id = el.dataset.id;
  if (act === 'modal-close') return closeModal();
  if (act === 'task-start') {
    const tk = findTask(id); startTimer({ taskId: tk.id, unitId: tk.unitId, subject: tk.subject, kind: tk.kind, title: tk.title }); render();
  }
  if (act === 'task-done' || act === 'task-more') {
    const tk = findTask(id); openFinishDialog({ taskId: tk.id, unitId: tk.unitId, subject: tk.subject, kind: tk.kind, title: tk.title }, act === 'task-done' ? tk.planned : 15, false);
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
    const t = today(), old = S.plans[t], fresh = L.buildPlan(t, S.settings, UNITS, S.prog, S.sessions);
    const keep = old.tasks.filter(x => x.done);
    fresh.tasks = [...keep, ...fresh.tasks.filter(x => !keep.some(k => k.id === x.id))];
    S.plans[t] = await db.put('plans', fresh); render(); toast('Plan updated');
  }
  if (act === 'note') openNote(id);
  if (act === 'save-settings') {
    const st = S.settings;
    st.name = $('#s-name').value.trim();
    st.dailyMinutes = Math.min(720, Math.max(60, +$('#s-daily').value || 300));
    st.streakMin = Math.min(240, Math.max(10, +$('#s-streak').value || 30));
    st.firstPassDays = Math.min(730, Math.max(30, +$('#s-pass').value || 180));
    st.examLabel = $('#s-exam').value.trim() || 'CE-2028';
    S.settings = await db.put('meta', st); Sync.scheduleSync(); toast('Settings saved. Tap ↻ Re-plan on Today to apply a new daily time.'); render();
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
  if (act === 'export') exportBackup();
  if (act === 'reset') {
    if (prompt('This erases ALL data on this device (cloud copy is not touched). Type ERASE to confirm.') !== 'ERASE') return;
    await db.clearAll(); localStorage.removeItem(TKEY); location.reload();
  }
});

document.addEventListener('change', async e => {
  const el = e.target.closest('[data-act="set-status"]'); if (!el) return;
  const id = el.dataset.id, v = el.value, t = today();
  const p = { id, status: 'not', minutes: 0, revStage: 0, ...(S.prog[id] || {}) };
  p.status = v;
  if (v === 'done' && !p.completedAt) { p.completedAt = t; p.nextRev = L.addDays(t, 1); p.revStage = p.revStage || 0; celebrate(); }
  if (v === 'not' || v === 'learning') { delete p.completedAt; delete p.nextRev; }
  S.prog[id] = await db.put('progress', p); Sync.scheduleSync(); toast(`Status: ${L.STATUS[v]}`); render();
});

function openLogDialog() {
  const opts = COMPULSORY.map(s => `<option value="${s.id}">${s.icon} ${esc(s.name)}</option>`).join('');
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
  for (const s of ['progress', 'sessions', 'plans', 'notes', 'meta']) data[s] = await db.all(s);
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
    for (const s of ['progress', 'sessions', 'plans', 'notes', 'meta']) {
      for (const r of data[s] || []) {
        const cur = await db.get(s, r.id);
        if (!cur || (r._u || 0) > (cur._u || 0)) await db.putRaw(s, { ...r, _dirty: 1 });
      }
    }
    await loadAll(); await ensureSetup(); render(); toast('Backup restored ✓'); Sync.scheduleSync();
  } catch (err) { toast('⚠ ' + err.message); }
}

// ======================= boot =======================
async function boot() {
  await loadAll();
  await ensureSetup();
  render();
  requestPersistence();
  Sync.syncState.listeners.add(st => {
    const el = $('#sync-dot'); if (el) { el.className = 'sync-dot ' + st.status; el.title = 'Sync: ' + st.status; }
    const s2 = $('#sync-status'); if (s2 && route().name === 'settings') render();
  });
  window.addEventListener('synced', async () => { await loadAll(); await ensureSetup(); if (!$('#modal').hidden) return; render(); });
  Sync.initSync();
  // New day while the app stays open
  let lastDay = today();
  setInterval(async () => { if (today() !== lastDay) { lastDay = today(); await ensureSetup(); render(); } }, 60000);
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
}
$('#modal').addEventListener('click', e => { if (e.target.id === 'modal') closeModal(); });
boot();
window.__app = { S, UNITS, L }; // for testing
