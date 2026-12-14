// Stage 2 · M5 — Vocabulary (spaced repetition) and Newspaper / Current-affairs log.
// Vocabulary and newspaper time are separate from compulsory-subject targets
// (newspaper counts toward Current Affairs only if enabled in Settings).

let C = null;
export function initEnglish(ctx) { C = ctx; }
export const E = { vocab: [], news: [] };
export async function loadEnglish() {
  E.vocab = (await C.db.all('vocab')).filter(v => !v.deleted);
  E.news = (await C.db.all('news')).filter(n => !n.deleted);
}
const GAPS = [1, 3, 7, 21, 45];
let VQ = '', NQ = '', draft = null;
let WQ = '', WP = '', WSORT = 'date', WEDIT = null;

// ---------------- Vocabulary ----------------
export function viewVocab() {
  const { esc } = C, t = C.today();
  const due = E.vocab.filter(v => v.nextRev <= t);
  const learned = E.vocab.filter(v => (v.stage || 0) >= GAPS.length);
  const list = E.vocab.filter(v => !VQ || (v.word + ' ' + v.meaning + ' ' + (v.urdu || '')).toLowerCase().includes(VQ.toLowerCase()))
    .sort((a, b) => b.learned.localeCompare(a.learned) || a.word.localeCompare(b.word));
  const d = draft || {};
  return `<a href="#/practice" class="back">← Practice</a><h1>🔤 Vocabulary</h1>
  <section class="stats"><div class="card stat"><b>${E.vocab.length}</b><span>Words saved</span><em>${learned.length} fully learned</em></div>
    <div class="card stat"><b>${due.length}</b><span>Due for revision today</span><em>spaced: 1 → 3 → 7 → 21 → 45 days</em></div></section>
  ${due.length ? `<a class="btn primary" href="#/vocabpractice">▶ Practice ${due.length} due word(s)</a>` : ''}
  <section class="card"><h3>Add a word</h3>
    <div class="row gap"><input id="v-word" placeholder="English word, e.g. ameliorate" value="${esc(d.word || '')}" style="flex:1;min-width:180px"></div>
    <div class="hours">
      <label class="field">Simple English meaning<input id="v-meaning" value="${esc(d.meaning || '')}"></label>
      <label class="field">Roman Urdu meaning<input id="v-urdu" value="${esc(d.urdu || '')}"></label>
      <label class="field">Part of speech<input id="v-pos" value="${esc(d.pos || '')}"></label>
      <label class="field">Synonyms (comma separated)<input id="v-syn" value="${esc((d.synonyms || []).join(', '))}"></label>
      <label class="field">Antonyms (comma separated)<input id="v-ant" value="${esc((d.antonyms || []).join(', '))}"></label>
      <label class="field">Context of use<input id="v-ctx" value="${esc(d.context || '')}" placeholder="formal / essays / newspapers…"></label></div>
    <label class="field">Example sentence<input id="v-ex" value="${esc(d.example || '')}"></label>
    <div class="row end"><button class="btn ghost" data-act="v-clear">Clear</button><button class="btn primary" data-act="v-save">Save word</button></div></section>
  <section class="card"><div class="row between"><h3>My words</h3><input id="v-q" placeholder="Search…" value="${esc(VQ)}" style="width:200px"></div>
    ${list.map(v => `<div class="vw"><div class="grow"><b>${esc(v.word)}</b> <span class="muted sm">${esc(v.pos || '')}</span> ${v.source === 'gemini' ? '<span class="pill src-ai">🤖 AI-filled</span>' : ''}
      <div>${esc(v.meaning)}${v.urdu ? ` · <i>${esc(v.urdu)}</i>` : ''}</div>
      <div class="muted sm">${v.synonyms?.length ? 'Syn: ' + esc(v.synonyms.join(', ')) : ''}${v.antonyms?.length ? ' · Ant: ' + esc(v.antonyms.join(', ')) : ''}</div>
      ${v.example ? `<div class="sm">“${esc(v.example)}”</div>` : ''}
      <div class="muted sm">Learned ${v.learned} · next revision ${v.nextRev} · stage ${Math.min(v.stage || 0, GAPS.length)}/${GAPS.length}</div></div>
      <button class="btn ghost sm" data-act="v-del" data-id="${v.id}" title="Delete word">🗑</button></div>`).join('') || '<p class="muted sm">No words yet.</p>'}</section>`;
}
export function wireVocab() {
  const q = document.getElementById('v-q');
  if (q) q.oninput = e => { VQ = e.target.value; const pos = e.target.selectionStart; C.render(); const n = document.getElementById('v-q'); n.focus(); n.setSelectionRange(pos, pos); };
}
const readForm = () => {
  const g = id => document.getElementById(id)?.value.trim() || '';
  const arr = s => s.split(',').map(x => x.trim()).filter(Boolean);
  return { word: g('v-word'), meaning: g('v-meaning'), urdu: g('v-urdu'), pos: g('v-pos'), synonyms: arr(g('v-syn')), antonyms: arr(g('v-ant')), context: g('v-ctx'), example: g('v-ex') };
};

export function viewVocabPractice() {
  const { esc } = C, t = C.today();
  const due = E.vocab.filter(v => v.nextRev <= t);
  if (!due.length) return `<a href="#/vocab" class="back">← Vocabulary</a><h1>All done for today 🎉</h1><p class="muted">No words are due. Add new words or come back tomorrow.</p>`;
  const v = due[0];
  return `<a href="#/vocab" class="back">← Vocabulary</a><h1>Vocabulary practice <span class="muted sm">${due.length} left</span></h1>
  <section class="card flash"><div class="fw">${esc(v.word)}</div><div class="muted">${esc(v.pos || '')}</div>
    <p class="muted sm">Say the meaning, a synonym and use it in a sentence — then reveal.</p>
    <details class="kp"><summary>Reveal</summary>
      <p><b>${esc(v.meaning)}</b>${v.urdu ? `<br><i>${esc(v.urdu)}</i>` : ''}</p>
      ${v.synonyms?.length ? `<p class="sm">Synonyms: ${esc(v.synonyms.join(', '))}</p>` : ''}${v.antonyms?.length ? `<p class="sm">Antonyms: ${esc(v.antonyms.join(', '))}</p>` : ''}
      ${v.example ? `<p class="sm">“${esc(v.example)}”</p>` : ''}
      <div class="row gap" style="margin-top:10px"><button class="btn danger" data-act="v-review" data-id="${v.id}" data-ok="0">✗ I forgot</button><button class="btn primary" data-act="v-review" data-id="${v.id}" data-ok="1">✓ I knew it</button></div></details></section>`;
}

// ---------------- Newspaper word notebook ----------------
// Words met while reading the newspaper, saved in the same "vocab" store
// (so they also get spaced revision) with the paper, date and article.
export function viewWords() {
  const { esc } = C, t = C.today();
  const e = WEDIT ? E.vocab.find(v => v.id === WEDIT) || {} : {};
  const last = E.vocab.filter(v => v.paper).sort((a, b) => (b.newsDate || '').localeCompare(a.newsDate || ''))[0] || {};
  const papers = [...new Set(E.vocab.map(v => v.paper).filter(Boolean))].sort();
  const q = WQ.toLowerCase();
  const list = E.vocab.filter(v => (!WP || v.paper === WP) && (!q || [v.word, v.meaning, v.urdu, (v.synonyms || []).join(' '), (v.antonyms || []).join(' '), v.article, v.example, v.paperSentence].join(' ').toLowerCase().includes(q)));
  const day = v => v.newsDate || v.learned || '';
  let body;
  if (WSORT === 'az') body = list.sort((a, b) => a.word.localeCompare(b.word)).map(card).join('');
  else {
    const by = {}; for (const v of list) (by[day(v)] ||= []).push(v);
    body = Object.keys(by).sort().reverse().map(d => `<div class="lbl">${d ? C.parse(d).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) : 'No date'} <span class="muted sm">· ${by[d].length} word(s)</span></div>${by[d].sort((a, b) => a.word.localeCompare(b.word)).map(card).join('')}`).join('');
  }
  function card(v) {
    return `<div class="vw"><div class="grow"><b>${esc(v.word)}</b> <span class="muted sm">${esc(v.pos || '')}</span>
      <div>${esc(v.meaning)}${v.urdu ? ` · <i>${esc(v.urdu)}</i>` : ''}</div>
      ${v.synonyms?.length ? `<div class="sm"><b>Synonyms:</b> ${esc(v.synonyms.join(', '))}</div>` : ''}${v.antonyms?.length ? `<div class="sm"><b>Antonyms:</b> ${esc(v.antonyms.join(', '))}</div>` : ''}
      ${v.paperSentence ? `<div class="sm">📰 “${esc(v.paperSentence)}”</div>` : ''}${v.example ? `<div class="sm">✍️ “${esc(v.example)}”</div>` : ''}
      <div class="muted sm">${v.paper ? esc(v.paper) + ' · ' : ''}${v.article ? (v.link ? `<a href="${esc(v.link)}" target="_blank" rel="noopener">${esc(v.article)}</a>` : esc(v.article)) : (v.link ? `<a href="${esc(v.link)}" target="_blank" rel="noopener">article link</a>` : '')}</div></div>
      <div class="row gap"><button class="btn ghost sm" data-act="w-edit" data-id="${v.id}" title="Edit">✎</button><button class="btn ghost sm" data-act="v-del" data-id="${v.id}" title="Delete word">🗑</button></div></div>`;
  }
  const todayN = E.vocab.filter(v => day(v) === t).length;
  const f = (id, label, val, ph = '', type = 'text') => `<label class="field">${label}<input id="${id}" type="${type}" value="${esc(val || '')}" placeholder="${esc(ph)}"></label>`;
  return `<a href="#/english" class="back">← English Lab</a><h1>📓 Newspaper word notebook</h1>
  <p class="sub">Write difficult words from today's newspaper. Each word is saved as a note and also comes back for revision (1 → 3 → 7 → 21 → 45 days). ${todayN} word(s) added today.</p>
  <section class="card"><h3>${WEDIT ? 'Edit word' : 'Add a word'}</h3>
    <div class="hours">${f('w-date', 'Newspaper date', e.newsDate || t, '', 'date')}${f('w-paper', 'Newspaper', e.paper ?? last.paper, 'Dawn, The News, Express Tribune…')}
      ${f('w-art', 'Article headline', e.article ?? (WEDIT ? '' : last.newsDate === t ? last.article : ''), 'optional')}${f('w-link', 'Article link', e.link ?? (WEDIT ? '' : last.newsDate === t ? last.link : ''), 'https://… (optional)', 'url')}</div>
    <div class="hours">${f('w-word', 'Difficult word', e.word, 'e.g. ameliorate')}${f('w-pos', 'Part of speech', e.pos, 'noun / verb / adjective…')}
      ${f('w-mean', 'Meaning (simple English)', e.meaning)}${f('w-urdu', 'Meaning in Urdu / Roman Urdu', e.urdu)}
      ${f('w-syn', 'Synonyms (comma separated)', (e.synonyms || []).join(', '))}${f('w-ant', 'Antonyms (comma separated)', (e.antonyms || []).join(', '))}</div>
    ${f('w-psent', 'Sentence from the newspaper', e.paperSentence, 'copy the line where you found the word (optional)')}
    ${f('w-ex', 'My own sentence', e.example, 'use the word in your own sentence')}
    <div class="row end">${WEDIT ? '<button class="btn ghost" data-act="w-cancel">Cancel</button>' : ''}<button class="btn primary" data-act="w-save">${WEDIT ? 'Save changes' : 'Save word'}</button></div></section>
  <section class="card"><div class="row between" style="flex-wrap:wrap;gap:8px"><h3>My notebook <span class="muted sm">${list.length} of ${E.vocab.length}</span></h3>
    <div class="row gap" style="flex-wrap:wrap"><input id="w-q" placeholder="Search words, meanings…" value="${esc(WQ)}" style="width:190px">
      <select id="w-p" style="width:auto"><option value="">All newspapers</option>${papers.map(p => `<option ${p === WP ? 'selected' : ''}>${esc(p)}</option>`).join('')}</select>
      <select id="w-s" style="width:auto"><option value="date" ${WSORT === 'date' ? 'selected' : ''}>By date</option><option value="az" ${WSORT === 'az' ? 'selected' : ''}>A–Z</option></select></div></div>
    ${body || '<p class="muted sm">No words yet. Add your first word from today\'s newspaper.</p>'}</section>`;
}
export function wireWords() {
  const q = document.getElementById('w-q'); if (!q) return;
  q.oninput = e => { WQ = e.target.value; const pos = e.target.selectionStart; C.render(); const n = document.getElementById('w-q'); n.focus(); n.setSelectionRange(pos, pos); };
  document.getElementById('w-p').onchange = e => { WP = e.target.value; C.render(); };
  document.getElementById('w-s').onchange = e => { WSORT = e.target.value; C.render(); };
}

// ---------------- Newspaper ----------------
export function viewNews() {
  const { esc } = C;
  const subs = C.SUBJECTS();
  const list = E.news.filter(n => !NQ || JSON.stringify([n.title, n.source, n.facts, n.summary, n.arguments]).toLowerCase().includes(NQ.toLowerCase()))
    .sort((a, b) => b.date.localeCompare(a.date));
  const tName = id => C.UNITS().find(u => u.topicId === id)?.topic || id;
  return `<a href="#/practice" class="back">← Practice</a><h1>📰 Newspaper & Current Affairs</h1>
  <p class="muted sm">Log what you read. Reading time is separate from your Current Affairs target unless you turned that on in Settings.</p>
  <section class="card"><h3>New entry</h3>
    <div class="hours">
      <label class="field">Date read<input id="n-date" type="date" value="${C.today()}"></label>
      <label class="field">Newspaper / source<input id="n-src" placeholder="Dawn, The News, Express Tribune…"></label>
      <label class="field">Publication date<input id="n-pub" type="date" value="${C.today()}"></label>
      <label class="field">Subject<select id="n-sub">${subs.map(s => `<option value="${s.id}" ${s.id === 'CA' ? 'selected' : ''}>${s.icon} ${esc(s.short)}</option>`).join('')}</select></label>
      <label class="field">Syllabus topic<select id="n-top"></select></label>
      <label class="field">Minutes spent (optional)<input id="n-min" type="number" min="0" max="300" placeholder="0"></label></div>
    <label class="field">Article title<input id="n-title"></label>
    <label class="field">Important facts (dates, numbers, names)<textarea id="n-facts" rows="3"></textarea></label>
    <label class="field">My own summary<textarea id="n-sum" rows="3"></textarea></label>
    <label class="field">Important arguments / analysis<textarea id="n-arg" rows="3"></textarea></label>
    <div class="row end"><button class="btn primary" data-act="n-save">Save entry</button></div></section>
  <section class="card"><div class="row between"><h3>My log <span class="muted sm">${E.news.length}</span></h3><input id="n-q" placeholder="Search…" value="${esc(NQ)}" style="width:200px"></div>
  ${list.map(n => `<details class="topic"><summary><span class="ref">${n.date}</span><span class="grow">${esc(n.title)}</span><span class="muted sm">${esc(n.source || '')}</span></summary>
    <div class="muted sm">${esc(C.SUBJ()[n.subject]?.short || n.subject)}${n.topic ? ' · ' + esc(tName(n.topic)) : ''}${n.pubDate ? ' · published ' + n.pubDate : ''}${n.minutes ? ' · ' + n.minutes + ' min' : ''}</div>
    ${n.facts ? `<p><b>Facts:</b> ${esc(n.facts)}</p>` : ''}${n.summary ? `<p><b>Summary:</b> ${esc(n.summary)}</p>` : ''}${n.arguments ? `<p><b>Arguments:</b> ${esc(n.arguments)}</p>` : ''}
    <div class="row end"><button class="btn ghost sm" data-act="n-del" data-id="${n.id}">🗑 Delete</button></div></details>`).join('') || '<p class="muted sm">No entries yet.</p>'}</section>`;
}
export function wireNews() {
  const s = document.getElementById('n-sub'); if (!s) return;
  const fill = () => { const tops = [...new Map(C.UNITS().filter(u => u.subject === s.value).map(u => [u.topicId, u.topic])).entries()]; document.getElementById('n-top').innerHTML = '<option value="">— none —</option>' + tops.map(([id, t]) => `<option value="${id}">${C.esc(t.slice(0, 70))}</option>`).join(''); };
  s.onchange = fill; fill();
  const q = document.getElementById('n-q');
  if (q) q.oninput = e => { NQ = e.target.value; const pos = e.target.selectionStart; C.render(); const n = document.getElementById('n-q'); n.focus(); n.setSelectionRange(pos, pos); };
}

// ---------------- actions ----------------
export async function englishAction(act, el) {
  const { db, toast } = C;
  if (act === 'w-edit') { WEDIT = el.dataset.id; C.render(); window.scrollTo(0, 0); return true; }
  if (act === 'w-cancel') { WEDIT = null; C.render(); return true; }
  if (act === 'w-save') {
    const g = id => document.getElementById(id)?.value.trim() || '';
    const arr = x => x.split(',').map(y => y.trim()).filter(Boolean);
    const f = { word: g('w-word'), pos: g('w-pos'), meaning: g('w-mean'), urdu: g('w-urdu'), synonyms: arr(g('w-syn')), antonyms: arr(g('w-ant')),
      example: g('w-ex'), paperSentence: g('w-psent'), newsDate: g('w-date') || C.today(), paper: g('w-paper'), article: g('w-art'), link: g('w-link') };
    if (!f.word || !f.meaning) { toast('Word and meaning are required'); return true; }
    if (f.link && !/^https?:\/\//i.test(f.link)) { toast('The link must start with https://'); return true; }
    if (WEDIT) {
      const old = E.vocab.find(x => x.id === WEDIT);
      if (E.vocab.some(v => v.id !== WEDIT && v.word.toLowerCase() === f.word.toLowerCase())) { toast('Another entry already has this word'); return true; }
      const saved = await db.put('vocab', { ...old, ...f }); E.vocab = E.vocab.map(x => (x.id === saved.id ? saved : x));
      WEDIT = null; C.Sync.scheduleSync(); toast('Changes saved ✓'); C.render(); return true;
    }
    const dup = E.vocab.find(v => v.word.toLowerCase() === f.word.toLowerCase());
    if (dup) { WEDIT = dup.id; toast('This word is already in your notebook — opened it so you can add to it'); C.render(); window.scrollTo(0, 0); return true; }
    const v = await db.put('vocab', { id: C.uid(), ...f, source: 'newspaper', learned: C.today(), stage: 0, nextRev: C.addDays(C.today(), 1), history: [] });
    E.vocab.push(v); C.Sync.scheduleSync(); toast('Word saved ✓');
    C.render(); setTimeout(() => document.getElementById('w-word')?.focus(), 50); return true;
  }
  if (act === 'v-clear') { draft = null; C.render(); return true; }
  if (act === 'v-save') {
    const f = readForm();
    if (!f.word || !f.meaning) { toast('Word and meaning are required'); return true; }
    if (E.vocab.some(v => v.word.toLowerCase() === f.word.toLowerCase())) { toast('This word is already saved'); return true; }
    const src = 'manual';
    const v = await db.put('vocab', { id: C.uid(), ...f, source: src, learned: C.today(), stage: 0, nextRev: C.addDays(C.today(), 1), history: [] });
    E.vocab.push(v); draft = null; C.Sync.scheduleSync(); toast('Word saved ✓'); C.render(); return true;
  }
  if (act === 'v-del') {
    if (!confirm('Delete this word? (Only the word is deleted; nothing else.)')) return true;
    const v = E.vocab.find(x => x.id === el.dataset.id);
    await db.put('vocab', { ...v, deleted: true }); E.vocab = E.vocab.filter(x => x.id !== v.id);
    C.Sync.scheduleSync(); C.render(); return true;
  }
  if (act === 'v-review') {
    const v = E.vocab.find(x => x.id === el.dataset.id), ok = el.dataset.ok === '1';
    const stage = ok ? (v.stage || 0) + 1 : 0;
    const nv = { ...v, stage, nextRev: C.addDays(C.today(), ok ? GAPS[Math.min(stage, GAPS.length - 1)] : 1), history: [...(v.history || []), { date: C.today(), ok }] };
    const saved = await db.put('vocab', nv); E.vocab = E.vocab.map(x => (x.id === saved.id ? saved : x));
    C.Sync.scheduleSync(); C.render(); return true;
  }
  if (act === 'n-save') {
    const g = id => document.getElementById(id).value.trim();
    if (!g('n-title')) { toast('Add the article title'); return true; }
    const minutes = Math.max(0, Math.min(300, +g('n-min') || 0));
    const n = await db.put('news', { id: C.uid(), date: g('n-date') || C.today(), source: g('n-src'), pubDate: g('n-pub'), subject: g('n-sub'), topic: g('n-top') || null, title: g('n-title'), facts: g('n-facts'), summary: g('n-sum'), arguments: g('n-arg'), minutes });
    E.news.push(n);
    if (minutes) await C.logSession({ minutes, kind: 'news', subject: C.S.settings.countNewsAsCA ? 'CA' : null, title: 'Newspaper: ' + n.title });
    C.Sync.scheduleSync(); toast('Entry saved ✓'); C.render(); return true;
  }
  if (act === 'n-del') {
    if (!confirm('Delete this entry? (Your study sessions are not affected.)')) return true;
    const n = E.news.find(x => x.id === el.dataset.id);
    await db.put('news', { ...n, deleted: true }); E.news = E.news.filter(x => x.id !== n.id);
    C.Sync.scheduleSync(); C.render(); return true;
  }
  return false;
}
