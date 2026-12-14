// Stage 2 · M6 — Private personal library.
// Files: Supabase Storage, PRIVATE bucket "library", path "<user id>/<file id>-<name>".
//        Storage rules allow each user to read/write only their own folder.
// Details (folder, tags, description, subject/topic, bookmarks, reading progress):
//        records in the 'library' store → synced through the existing records table.
// Offline copies: optional, per device, kept in the browser's Cache Storage and
//        clearly labelled. Browser storage can be cleared, so the cloud copy is the master.
import { getSupabase } from './sync.js?v=2m6b';

let C = null;
export function initLibrary(ctx) { C = ctx; }
export const LB = { items: [], offline: new Set() };
const BUCKET = 'library', MAX = 50 * 1024 * 1024, FREE_TOTAL = 1024 * 1024 * 1024;
const OFF = 'css-lib-offline';
let cwd = null, LQ = '', LT = '', busy = '';

export async function loadLibrary() {
  LB.items = (await C.db.all('library')).filter(x => !x.deleted);
  try { const c = await caches.open(OFF); LB.offline = new Set((await c.keys()).map(r => new URL(r.url).pathname.split('/').pop())); } catch { LB.offline = new Set(); }
}
const fmtSize = b => (b > 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB');
const icon = it => it.type === 'folder' ? '📁' : /pdf/.test(it.mime) ? '📕' : /image/.test(it.mime) ? '🖼️' : /word|document/.test(it.mime) ? '📄' : /presentation|powerpoint/.test(it.mime) ? '📊' : /sheet|excel|csv/.test(it.mime) ? '📈' : '📎';
const safe = n => n.replace(/[^\w.\-]+/g, '_').slice(-80);
const crumbs = () => { const out = []; let f = cwd; while (f) { const it = LB.items.find(x => x.id === f); if (!it) break; out.unshift(it); f = it.parent; } return out; };

export function viewLibrary() {
  const { esc } = C;
  const files = LB.items.filter(x => x.type === 'file');
  const used = files.reduce((a, f) => a + (f.size || 0), 0);
  const searching = LQ || LT;
  const list = (searching ? LB.items.filter(x => x.type === 'file') : LB.items.filter(x => (x.parent || null) === cwd))
    .filter(x => !LQ || (x.name + ' ' + (x.desc || '') + ' ' + (x.tags || []).join(' ')).toLowerCase().includes(LQ.toLowerCase()))
    .filter(x => !LT || x.subject === LT)
    .sort((a, b) => (a.type === b.type ? a.name.localeCompare(b.name) : a.type === 'folder' ? -1 : 1));
  const tName = id => C.UNITS().find(u => u.topicId === id)?.topic || '';
  return `<a href="#/practice" class="back">← Practice</a><h1>📚 My Library</h1>
  <p class="muted sm">Private to your account: files are stored in your own Supabase bucket, readable only when you are signed in. Not on GitHub.</p>
  <section class="card"><div class="row between"><b>Storage used: ${fmtSize(used)} of about 1 GB (free plan)</b><span class="muted sm">${files.length} files · max 50 MB each</span></div>
    ${C.bar(used / FREE_TOTAL * 100, used / FREE_TOTAL > 0.8 ? 'var(--bad)' : 'var(--accent)')}
    <p class="muted sm">The free plan is not unlimited. For very large books, consider keeping them in Google Drive and adding a note here instead.</p></section>
  ${busy ? `<div class="card note">⏳ ${esc(busy)}</div>` : ''}
  <section class="card row gap">
    <label class="btn primary">⬆ Upload files<input type="file" id="lib-up" multiple hidden accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.csv,.txt,.md,.rtf,.odt,.odp,.png,.jpg,.jpeg,.webp,.heic,.gif"></label>
    <button class="btn ghost" data-act="lib-folder">📁 New folder</button>
    <input id="lib-q" placeholder="Search name, tags, description…" value="${esc(LQ)}" style="flex:1;min-width:160px">
    <select id="lib-sub" style="width:auto"><option value="">All subjects</option>${C.SUBJECTS().map(s => `<option value="${s.id}" ${LT === s.id ? 'selected' : ''}>${s.icon} ${esc(s.short)}</option>`).join('')}</select>
  </section>
  ${!searching ? `<div class="crumbs"><a href="#/library" data-act="lib-cd" data-id="">🏠 Library</a>${crumbs().map(f => ` / <a href="#/library" data-act="lib-cd" data-id="${f.id}">${esc(f.name)}</a>`).join('')}</div>` : `<p class="muted sm">Search results in all folders</p>`}
  <section class="card">${list.map(it => `<div class="lib">
    <div class="lib-i">${icon(it)}</div>
    <div class="grow">${it.type === 'folder' ? `<a href="#/library" data-act="lib-cd" data-id="${it.id}"><b>${esc(it.name)}</b></a>` : `<b>${esc(it.name)}</b>`}
      ${it.type === 'file' ? `<div class="muted sm">${fmtSize(it.size)} · ${it.uploaded}${it.subject ? ' · ' + esc(C.SUBJ()[it.subject]?.short || it.subject) : ''}${it.topic ? ' · ' + esc(tName(it.topic)) : ''}${LB.offline.has(it.id) ? ' · <span class="pill st-done">📥 saved on this device</span>' : ''}</div>
      ${it.tags?.length ? `<div class="sm">${it.tags.map(t => `<span class="pill">#${esc(t)}</span>`).join(' ')}</div>` : ''}${it.desc ? `<div class="muted sm">${esc(it.desc)}</div>` : ''}
      ${it.bookmark || it.progress ? `<div class="sm">🔖 ${it.progress ? 'Read ' + it.progress + '%' : ''}${it.bookmark ? ' · ' + esc(it.bookmark) : ''}</div>` : ''}` : ''}</div>
    <div class="lib-act">${it.type === 'file' ? `<button class="btn primary sm" data-act="lib-open" data-id="${it.id}">Open</button>` : ''}<button class="btn ghost sm" data-act="lib-edit" data-id="${it.id}">✎</button></div></div>`).join('') || '<p class="muted sm">Nothing here yet. Upload PDFs, notes, past papers, reports, Word files, slides or photos of handwritten notes.</p>'}</section>
  <section class="card"><h3>Backup of library</h3><p class="muted sm">Your file details are included in Settings → Download backup. The files themselves stay in your private cloud bucket — download important ones (Open → Download) to keep your own copies too.</p>
    <button class="btn ghost sm" data-act="lib-list">⬇ Download file list (CSV)</button></section>`;
}
export function wireLibrary() {
  const { $ } = C;
  const up = $('#lib-up'); if (!up) return;
  up.onchange = e => uploadFiles([...e.target.files]);
  const q = $('#lib-q'); q.oninput = e => { LQ = e.target.value; const p = e.target.selectionStart; C.render(); const n = $('#lib-q'); n.focus(); n.setSelectionRange(p, p); };
  $('#lib-sub').onchange = e => { LT = e.target.value; C.render(); };
}

async function need() {
  const { client, user } = await getSupabase();
  if (!client || !user) throw new Error('Sign in to cloud sync first (Settings → Cloud sync). The library is stored in your private account.');
  if (!navigator.onLine) throw new Error('You are offline. Uploading and opening cloud files needs internet.');
  return { client, user };
}

async function uploadFiles(files) {
  if (!files.length) return;
  let ok = 0; const errs = [];
  try {
    const { client, user } = await need();
    for (const [i, f] of files.entries()) {
      busy = `Uploading ${i + 1}/${files.length}: ${f.name}…`; C.render();
      if (f.size > MAX) { errs.push(`${f.name}: larger than 50 MB (free plan limit)`); continue; }
      const id = C.uid(), path = `${user.id}/${id}-${safe(f.name)}`;
      const { error } = await client.storage.from(BUCKET).upload(path, f, { contentType: f.type || 'application/octet-stream', upsert: false });
      if (error) { errs.push(`${f.name}: ${error.message}`); continue; }
      const rec = await C.db.put('library', { id, type: 'file', name: f.name, path, size: f.size, mime: f.type || '', parent: cwd, uploaded: C.today(), tags: [], desc: '', subject: null, topic: null, bookmark: '', progress: 0 });
      LB.items.push(rec); ok++;
    }
  } catch (e) { errs.push(e.message); }
  busy = ''; C.Sync.scheduleSync(); C.render();
  if (ok) C.toast(`Uploaded ${ok} file(s) ✓`);
  if (errs.length) C.modal(`<h3>Some uploads failed</h3><ul>${errs.map(x => `<li>${C.esc(x)}</li>`).join('')}</ul><div class="row end"><button class="btn primary" data-act="modal-close">OK</button></div>`);
}

async function getBlob(it) {
  try { const c = await caches.open(OFF); const r = await c.match('/lib/' + it.id); if (r) return await r.blob(); } catch {}
  const { client } = await need();
  const { data, error } = await client.storage.from(BUCKET).download(it.path);
  if (error) throw new Error(error.message);
  return data;
}

function editDialog(it) {
  const { esc } = C;
  const folders = LB.items.filter(x => x.type === 'folder' && x.id !== it.id);
  const subs = C.SUBJECTS();
  C.modal(`<h3>${it.type === 'folder' ? 'Folder' : 'File'} details</h3>
    <label class="field">Name<input id="le-name" value="${esc(it.name)}"></label>
    <label class="field">Folder<select id="le-parent"><option value="">🏠 Library (top)</option>${folders.map(f => `<option value="${f.id}" ${it.parent === f.id ? 'selected' : ''}>📁 ${esc(f.name)}</option>`).join('')}</select></label>
    ${it.type === 'file' ? `<label class="field">Tags (comma separated)<input id="le-tags" value="${esc((it.tags || []).join(', '))}"></label>
    <label class="field">Description<textarea id="le-desc" rows="2">${esc(it.desc || '')}</textarea></label>
    <label class="field">Subject<select id="le-sub"><option value="">—</option>${subs.map(s => `<option value="${s.id}" ${it.subject === s.id ? 'selected' : ''}>${s.icon} ${esc(s.short)}</option>`).join('')}</select></label>
    <label class="field">Syllabus topic<select id="le-top"></select></label>
    <label class="field">Bookmark / where I stopped<input id="le-bm" value="${esc(it.bookmark || '')}" placeholder="e.g. page 45, chapter 3"></label>
    <label class="field">Reading progress (%)<input id="le-pr" type="number" min="0" max="100" value="${it.progress || 0}"></label>` : ''}
    <div class="row between" style="margin-top:.8rem"><button class="btn danger sm" data-act="lib-del" data-id="${it.id}">🗑 Delete</button>
    <span class="row gap"><button class="btn ghost" data-act="modal-close">Cancel</button><button class="btn primary" data-act="lib-save" data-id="${it.id}">Save</button></span></div>`);
  const s = document.getElementById('le-sub');
  if (s) { const fill = () => { document.getElementById('le-top').innerHTML = '<option value="">—</option>' + [...new Map(C.UNITS().filter(u => u.subject === s.value).map(u => [u.topicId, u.topic])).entries()].map(([id, t]) => `<option value="${id}" ${it.topic === id ? 'selected' : ''}>${esc(t.slice(0, 70))}</option>`).join(''); }; s.onchange = fill; fill(); }
}

export async function libraryAction(act, el) {
  const { db, toast, esc } = C;
  const it = el.dataset.id ? LB.items.find(x => x.id === el.dataset.id) : null;
  if (act === 'lib-cd') { cwd = el.dataset.id || null; LQ = ''; C.render(); return true; }
  if (act === 'lib-folder') {
    const name = prompt('Folder name:'); if (!name?.trim()) return true;
    const rec = await db.put('library', { id: C.uid(), type: 'folder', name: name.trim(), parent: cwd });
    LB.items.push(rec); C.Sync.scheduleSync(); C.render(); return true;
  }
  if (act === 'lib-edit') { editDialog(it); return true; }
  if (act === 'lib-save') {
    const g = id => document.getElementById(id);
    let parent = g('le-parent').value || null;
    // prevent moving a folder inside itself
    for (let p = parent; p; p = LB.items.find(x => x.id === p)?.parent) if (p === it.id) { toast('A folder cannot go inside itself'); return true; }
    const upd = { ...it, name: g('le-name').value.trim() || it.name, parent };
    if (it.type === 'file') Object.assign(upd, { tags: g('le-tags').value.split(',').map(x => x.trim()).filter(Boolean), desc: g('le-desc').value.trim(), subject: g('le-sub').value || null, topic: g('le-top').value || null, bookmark: g('le-bm').value.trim(), progress: Math.max(0, Math.min(100, +g('le-pr').value || 0)) });
    const saved = await db.put('library', upd); LB.items = LB.items.map(x => (x.id === saved.id ? saved : x));
    C.closeModal(); C.Sync.scheduleSync(); C.render(); return true;
  }
  if (act === 'lib-del') {
    if (it.type === 'folder') {
      if (LB.items.some(x => x.parent === it.id)) { toast('Folder is not empty — move or delete its contents first'); return true; }
      if (!confirm(`Delete folder "${it.name}"?`)) return true;
    } else if (!confirm(`Permanently delete "${it.name}" from your cloud library?\n\nThis cannot be undone. Your study history, notes and progress are NOT affected.`)) return true;
    try {
      if (it.type === 'file') { const { client } = await need(); const { error } = await client.storage.from(BUCKET).remove([it.path]); if (error) throw new Error(error.message); try { (await caches.open(OFF)).delete('/lib/' + it.id); } catch {} }
      await db.put('library', { ...it, deleted: true }); LB.items = LB.items.filter(x => x.id !== it.id);
      C.closeModal(); C.Sync.scheduleSync(); toast('Deleted'); C.render();
    } catch (e) { toast('⚠ ' + e.message); }
    return true;
  }
  if (act === 'lib-open') {
    busy = 'Opening ' + it.name + '…'; C.render();
    try {
      const blob = await getBlob(it); const url = URL.createObjectURL(blob);
      const viewable = /pdf|image|text/.test(it.mime);
      C.modal(`<h3>${esc(it.name)}</h3>
        ${/image/.test(it.mime) ? `<img src="${url}" style="max-width:100%;border-radius:10px">` : /pdf/.test(it.mime) ? `<iframe src="${url}" style="width:100%;height:65vh;border:0;border-radius:10px;background:#fff"></iframe>` : /^text\//.test(it.mime) ? `<pre class="qfull">${esc((await blob.text()).slice(0, 20000))}</pre>` : '<p class="muted">Preview is not available for this file type — download it to open in another app.</p>'}
        <div class="row between" style="margin-top:10px"><span class="row gap">
          <a class="btn ghost sm" href="${url}" download="${esc(it.name)}">⬇ Download</a>
          ${viewable ? `<a class="btn ghost sm" href="${url}" target="_blank" rel="noopener">↗ Open in new tab</a>` : ''}
          ${LB.offline.has(it.id) ? `<button class="btn ghost sm" data-act="lib-offdel" data-id="${it.id}">Remove device copy</button>` : `<button class="btn ghost sm" data-act="lib-off" data-id="${it.id}">📥 Save on this device</button>`}</span>
          <button class="btn primary sm" data-act="modal-close">Close</button></div>
        <p class="hint">Device copies are kept only on this device and the browser may clear them; your cloud copy is the main one.</p>`);
    } catch (e) { toast('⚠ ' + e.message); }
    busy = ''; C.render(); return true;
  }
  if (act === 'lib-off') {
    try { const blob = await getBlob(it); const c = await caches.open(OFF); await c.put('/lib/' + it.id, new Response(blob, { headers: { 'Content-Type': it.mime || 'application/octet-stream' } })); LB.offline.add(it.id); toast('Saved on this device ✓'); C.closeModal(); C.render(); }
    catch (e) { toast('⚠ ' + e.message); }
    return true;
  }
  if (act === 'lib-offdel') { try { (await caches.open(OFF)).delete('/lib/' + it.id); } catch {} LB.offline.delete(it.id); C.closeModal(); C.render(); return true; }
  if (act === 'lib-list') {
    const rows = [['Name', 'Folder', 'Size (bytes)', 'Uploaded', 'Subject', 'Tags', 'Description']].concat(LB.items.filter(x => x.type === 'file').map(f => [f.name, LB.items.find(x => x.id === f.parent)?.name || '', f.size, f.uploaded, f.subject || '', (f.tags || []).join(' '), f.desc || '']));
    const csv = rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = `css-library-list-${C.today()}.csv`; a.click(); return true;
  }
  return false;
}
