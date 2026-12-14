// Optional cloud sync with Supabase (free tier). The app works fully
// without it. When configured and signed in, local changes are uploaded
// and changes from your other devices are downloaded automatically
// whenever the internet is available.
import { db, STORES } from './db.js?v=2m6b';

const CFG_KEY = 'css-sync-config';
const PULL_KEY = 'css-sync-lastpull';
const SUPA_CDN = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';

let client = null;
// When the app gains new data types, download everything once more so that
// records skipped by an older version on this device are not missed.
const SCHEMA = '3';
if (localStorage.getItem('css-sync-schema') !== SCHEMA) { localStorage.removeItem(PULL_KEY); localStorage.setItem('css-sync-schema', SCHEMA); }
let busy = false;
export const syncState = { status: 'off', last: null, error: null, user: null, listeners: new Set() };
const emit = () => syncState.listeners.forEach(f => f(syncState));
const set = (k) => { Object.assign(syncState, k); emit(); };

export const getConfig = () => { try { return JSON.parse(localStorage.getItem(CFG_KEY)) || null; } catch { return null; } };
export function saveConfig(url, key) {
  localStorage.setItem(CFG_KEY, JSON.stringify({ url: url.trim().replace(/\/$/, ''), key: key.trim() }));
  client = null;
}
export function clearConfig() { localStorage.removeItem(CFG_KEY); localStorage.removeItem(PULL_KEY); client = null; set({ status: 'off', user: null }); }

async function getClient() {
  if (client) return client;
  const cfg = getConfig();
  if (!cfg) return null;
  const { createClient } = await import(SUPA_CDN);
  client = createClient(cfg.url, cfg.key, { auth: { persistSession: true, autoRefreshToken: true } });
  return client;
}

// For the private file library: the signed-in Supabase client and user (or nulls).
export async function getSupabase() {
  const c = await getClient().catch(() => null);
  if (!c) return { client: null, user: null };
  const { data } = await c.auth.getSession();
  return { client: c, user: data.session?.user || null };
}

export async function initSync() {
  const c = await getClient().catch(e => { set({ status: 'error', error: 'Could not load sync library (offline?)' }); return null; });
  if (!c) { if (!getConfig()) set({ status: 'off' }); return; }
  const { data } = await c.auth.getSession();
  set({ user: data.session?.user || null, status: data.session ? 'idle' : 'signed-out' });
  c.auth.onAuthStateChange((_e, session) => set({ user: session?.user || null, status: session ? 'idle' : 'signed-out' }));
  if (data.session) syncNow();
}

export async function signUp(email, password) {
  const c = await getClient(); const { data, error } = await c.auth.signUp({ email, password });
  if (error) throw error; return data;
}
export async function signIn(email, password) {
  const c = await getClient(); const { error } = await c.auth.signInWithPassword({ email, password });
  if (error) throw error; await syncNow();
}
export async function signOut() { const c = await getClient(); if (c) await c.auth.signOut(); localStorage.removeItem(PULL_KEY); }

// Merge two copies of the same day's plan: a task done on either device stays done.
function mergePlan(a, b) {
  const map = new Map();
  for (const t of [...(a.tasks || []), ...(b.tasks || [])]) {
    const x = map.get(t.id);
    if (!x) map.set(t.id, { ...t });
    else if (t.done && (!x.done || t.doneMinutes > x.doneMinutes)) map.set(t.id, { ...t });
  }
  const base = (a._u || 0) >= (b._u || 0) ? a : b;
  const tasks = [...map.values()];
  return { ...base, tasks, missed: tasks.length ? false : base.missed, _u: Math.max(a._u || 0, b._u || 0) };
}

export async function syncNow() {
  if (busy || !navigator.onLine) { if (!navigator.onLine) set({ status: 'offline' }); return; }
  const c = await getClient().catch(() => null);
  if (!c) return;
  const { data: sess } = await c.auth.getSession();
  if (!sess.session) { set({ status: 'signed-out' }); return; }
  busy = true; set({ status: 'syncing', error: null });
  try {
    const uid = sess.session.user.id;
    // ---- 1. Pull changes made on other devices ----
    const since = localStorage.getItem(PULL_KEY) || '1970-01-01T00:00:00Z';
    let maxSeen = since, from = 0;
    for (;;) {
      const { data, error } = await c.from('records').select('store,id,data,updated_at,synced_at')
        .gt('synced_at', since).order('synced_at').range(from, from + 999);
      if (error) throw error;
      for (const row of data) {
        if (!STORES.includes(row.store)) continue;
        const remote = { ...row.data, _u: Date.parse(row.updated_at), _dirty: 0 };
        const local = await db.get(row.store, row.id);
        if (!local) await db.putRaw(row.store, remote);
        else if (row.store === 'plans') {
          const m = mergePlan(local, remote);
          const changed = JSON.stringify(m.tasks) !== JSON.stringify(remote.tasks);
          await db.putRaw('plans', { ...m, _dirty: changed ? 1 : 0 });
        } else if (remote._u > (local._u || 0)) await db.putRaw(row.store, remote);
        if (row.synced_at > maxSeen) maxSeen = row.synced_at;
      }
      if (data.length < 1000) break;
      from += 1000;
    }
    // ---- 2. Push local changes ----
    for (const store of STORES) {
      const dirty = (await db.all(store)).filter(r => r._dirty);
      for (let i = 0; i < dirty.length; i += 200) {
        const chunk = dirty.slice(i, i + 200);
        const rows = chunk.map(r => {
          const { _dirty, _u, ...data } = r;
          return { user_id: uid, store, id: r.id, data, updated_at: new Date(_u || Date.now()).toISOString() };
        });
        const { error } = await c.from('records').upsert(rows, { onConflict: 'user_id,store,id' });
        if (error) throw error;
        for (const r of chunk) {
          const now = await db.get(store, r.id);
          if (now && now._u === r._u) await db.putRaw(store, { ...now, _dirty: 0 });
        }
      }
    }
    localStorage.setItem(PULL_KEY, maxSeen);
    set({ status: 'idle', last: new Date() });
    window.dispatchEvent(new CustomEvent('synced'));
  } catch (e) {
    set({ status: 'error', error: e.message || String(e) });
  } finally { busy = false; }
}

// Automatic triggers
let debounce = null;
export function scheduleSync() { clearTimeout(debounce); debounce = setTimeout(syncNow, 4000); }
window.addEventListener('online', () => syncNow());
window.addEventListener('offline', () => set({ status: 'offline' }));
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') syncNow(); });
setInterval(() => syncNow(), 120000);
