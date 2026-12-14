// Daily Content Manager — your own "admin" page for daily reading.
// You add items (newspaper links + notes, library books/PDFs, your notes/tips,
// a word or quote of the day) for any date; they appear on the Today page.
// Newspaper content itself is not copied into the app — only your link and notes.
let C = null;
export function initFeed(ctx) { C = ctx; }
export const FD = { items: [] };
export async function loadFeed() { FD.items = (await C.db.all('feed')).filter(x => !x.deleted); }
const KINDS = { article: ['📰', 'Newspaper / article link'], file: ['📕', 'Book / PDF from my library'], note: ['🗒️', 'My note / tip'], word: ['🔤', 'Word of the day'], quote: ['💬', 'Quote of the day'] };
let kind = 'article', FQ = '';

export function todayItems() {
  const t = C.today();
  const today = FD.items.filter(x => x.date === t);
  const pending = FD.items.filter(x => x.date < t && !x.read && (x.kind === 'article' || x.kind === 'file'));
  return { today, pending };
}

export function feedCard() {
  const { esc } = C;
  const { today, pending } = todayItems();
  if (!today.length && !pending.length) return `<a class="card note revchip" href="#/feed">📥 Add today's reading — Dawn article, a book chapter, a note or a word of the day →</a>`;
  const row = x => itemRow(x, true);
  return `<section class="card feed-card"><div class="row between"><h3>📖 Aaj ka reading</h3><a class="btn ghost sm" href="#/feed">＋ Add / manage</a></div>
    ${today.map(row).join('')}
    ${pending.length ? `<details><summary class="muted sm" style="cursor:pointer">${pending.length} unread item(s) from earlier days</summary>${pending.map(row).join('')}</details>` : ''}</section>`;
}

function itemRow(x, compact) {
  const { esc } = C;
  const [ic] = KINDS[x.kind] || ['📌'];
  const file = x.fileId ? C.libItems().find(f => f.id === x.fileId) : null;
  const tName = x.topic ? C.UNITS().find(u => u.topicId === x.topic)?.topic : '';
  const meta = [x.source, x.subject ? C.SUBJ()[x.subject]?.short : '', tName, compact ? '' : x.date].filter(Boolean).map(esc).join(' · ');
  let body = '';
  if (x.kind === 'word' || x.kind === 'quote') body = `<div class="quote">${esc(x.text)}${x.author ? `<div class="sm muted">— ${esc(x.author)}</div>` : ''}</div>`;
  return `<div class="feed-item ${x.read ? 'read' : ''}"><div class="feed-ic">${ic}</div><div class="grow">
      <b>${esc(x.title || (x.kind === 'word' ? 'Word of the day' : x.kind === 'quote' ? 'Quote of the day' : ''))}</b>${meta ? `<div class="muted sm">${meta}</div>` : ''}
      ${body}${x.notes ? `<div class="sm">${esc(x.notes)}</div>` : ''}
      <div class="row gap" style="margin-top:6px">
        ${x.url ? `<a class="btn ghost sm" href="${esc(x.url)}" target="_blank" rel="noopener">↗ Open link</a>` : ''}
        ${file ? `<button class="btn ghost sm" data-act="lib-open" data-id="${file.id}">📕 Open ${esc(file.name.slice(0, 30))}</button>` : (x.fileId ? '<span class="muted sm">(file no longer in library)</span>' : '')}
        ${x.kind === 'word' && x.text ? `<button class="btn ghost sm" data-act="feed-toword" data-id="${x.id}">＋ Save to Vocabulary</button>` : ''}
        ${x.kind === 'article' || x.kind === 'file' || x.kind === 'note' ? `<button class="btn ${x.read ? 'ghost' : 'primary'} sm" data-act="feed-read" data-id="${x.id}">${x.read ? '✓ Read' : 'Mark as read'}</button>` : ''}
        ${compact ? '' : `<button class="btn ghost sm" data-act="feed-del" data-id="${x.id}">🗑</button>`}
      </div></div></div>`;
}

export function viewFeed() {
  const { esc } = C;
  const files = C.libItems().filter(f => f.type === 'file');
  const list = FD.items.filter(x => !FQ || JSON.stringify([x.title, x.notes, x.text, x.source]).toLowerCase().includes(FQ.toLowerCase())).sort((a, b) => b.date.localeCompare(a.date));
  const byDate = {}; list.forEach(x => (byDate[x.date] ||= []).push(x));
  const f = (id, label, html) => `<label class="field">${label}${html}</label>`;
  return `<a href="#/today" class="back">← Today</a><h1>📥 Daily Content Manager</h1>
  <p class="muted sm">Your own content desk: add what you want to read or remember on any day. It appears on the Today page. For newspapers, save the article <b>link</b> and your notes (the newspaper's text is not copied into the app).</p>
  <section class="card"><div class="row gap">${Object.entries(KINDS).map(([k, [ic, l]]) => `<button class="btn ${kind === k ? 'primary' : 'ghost'} sm" data-act="feed-kind" data-k="${k}">${ic} ${l}</button>`).join('')}</div>
    <div class="hours">
      ${f('fd-date', 'Show on date', `<input id="fd-date" type="date" value="${C.today()}">`)}
      ${kind === 'article' ? f('', 'Source', `<input id="fd-src" placeholder="Dawn, The News, Express Tribune…" value="Dawn">`) : ''}
      ${['article', 'file', 'note'].includes(kind) ? f('', 'Subject', `<select id="fd-sub"><option value="">—</option>${C.SUBJECTS().map(s => `<option value="${s.id}">${s.icon} ${esc(s.short)}</option>`).join('')}</select>`) + f('', 'Syllabus topic', '<select id="fd-top"><option value="">—</option></select>') : ''}
    </div>
    ${kind === 'article' ? f('', 'Article title', '<input id="fd-title" placeholder="e.g. Editorial: Water security">') + f('', 'Link (URL)', '<input id="fd-url" type="url" placeholder="https://www.dawn.com/news/…">') : ''}
    ${kind === 'file' ? (files.length ? f('', 'Choose from your library', `<select id="fd-file">${files.map(x => `<option value="${x.id}">${esc(x.name)}</option>`).join('')}</select>`) + f('', 'What to read', '<input id="fd-title" placeholder="e.g. Chapter 3, pages 40–55">') : '<p class="muted sm">Your library is empty — upload books/PDFs in Practice → My Library first.</p>') : ''}
    ${kind === 'note' ? f('', 'Title', '<input id="fd-title" placeholder="e.g. Tip: précis title rule">') : ''}
    ${kind === 'word' ? f('', 'Word and meaning', '<input id="fd-text" placeholder="Ameliorate — to make better (behtar banana)">') : ''}
    ${kind === 'quote' ? f('', 'Quote', '<textarea id="fd-text" rows="2"></textarea>') + f('', 'Said by', '<input id="fd-author">') : ''}
    ${f('', kind === 'note' ? 'Note' : 'My notes (optional)', '<textarea id="fd-notes" rows="3"></textarea>')}
    <div class="row end"><button class="btn primary" data-act="feed-add">Add</button></div></section>
  <section class="card"><div class="row between"><h3>All content <span class="muted sm">${FD.items.length}</span></h3><input id="fd-q" placeholder="Search…" value="${esc(FQ)}" style="width:200px"></div>
    ${Object.entries(byDate).map(([d, xs]) => `<h4>${d === C.today() ? 'Today' : d}</h4>${xs.map(x => itemRow(x, false)).join('')}`).join('') || '<p class="muted sm">Nothing added yet.</p>'}</section>`;
}
export function wireFeed() {
  const s = document.getElementById('fd-sub');
  if (s) { const fill = () => { document.getElementById('fd-top').innerHTML = '<option value="">—</option>' + [...new Map(C.UNITS().filter(u => u.subject === s.value).map(u => [u.topicId, u.topic])).entries()].map(([id, t]) => `<option value="${id}">${C.esc(t.slice(0, 70))}</option>`).join(''); }; s.onchange = fill; }
  const q = document.getElementById('fd-q');
  if (q) q.oninput = e => { FQ = e.target.value; const p = e.target.selectionStart; C.render(); const n = document.getElementById('fd-q'); n.focus(); n.setSelectionRange(p, p); };
}

export async function feedAction(act, el) {
  const { db, toast } = C;
  if (act === 'feed-kind') { kind = el.dataset.k; C.render(); return true; }
  if (act === 'feed-add') {
    const g = id => document.getElementById(id)?.value.trim() || '';
    const rec = { id: C.uid(), kind, date: g('fd-date') || C.today(), title: g('fd-title'), url: g('fd-url'), source: g('fd-src'), subject: g('fd-sub') || null, topic: g('fd-top') || null, fileId: g('fd-file') || null, text: g('fd-text'), author: g('fd-author'), notes: g('fd-notes'), read: false, added: C.today() };
    if (kind === 'article' && !rec.title && !rec.url) return toast('Add a title or link'), true;
    if (rec.url && !/^https?:\/\//i.test(rec.url)) return toast('The link must start with https://'), true;
    if ((kind === 'word' || kind === 'quote') && !rec.text) return toast('Write the word or quote'), true;
    if (kind === 'note' && !rec.notes && !rec.title) return toast('Write the note'), true;
    if (kind === 'file' && !rec.fileId) return toast('Choose a file from your library'), true;
    const saved = await db.put('feed', rec); FD.items.push(saved); C.Sync.scheduleSync(); toast(rec.date === C.today() ? 'Added — it is on your Today page ✓' : 'Added for ' + rec.date + ' ✓'); C.render(); return true;
  }
  if (act === 'feed-read') { const x = FD.items.find(i => i.id === el.dataset.id); const s = await db.put('feed', { ...x, read: !x.read }); FD.items = FD.items.map(i => (i.id === s.id ? s : i)); C.Sync.scheduleSync(); C.render(); return true; }
  if (act === 'feed-del') { if (!confirm('Delete this item? (Library files and vocabulary are not affected.)')) return true; const x = FD.items.find(i => i.id === el.dataset.id); await db.put('feed', { ...x, deleted: true }); FD.items = FD.items.filter(i => i.id !== x.id); C.Sync.scheduleSync(); C.render(); return true; }
  if (act === 'feed-toword') { const x = FD.items.find(i => i.id === el.dataset.id); const [w, ...rest] = x.text.split(/\s[—–-]\s|:/); location.hash = '#/vocab'; setTimeout(() => { const a = document.getElementById('v-word'), b = document.getElementById('v-meaning'); if (a) a.value = w.trim(); if (b && rest.length) b.value = rest.join(' ').trim(); }, 150); return true; }
  return false;
}
