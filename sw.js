// The keeper of files on the phone: what has come once is not fetched twice, and the game opens without a signal.
// It never shows an old game: the page itself always comes from the host when there is one, and with it the list of all files with their marks (files.json, client/files-list.mjs). A file whose mark has changed is fetched anew.
const SHELF = 'titanth-1', BASE = new URL('./', self.location).href; let marks = null;
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => { for (const k of await caches.keys()) if (k !== SHELF) await caches.delete(k); await self.clients.claim(); })()));
const soon = (ms) => new Promise((ok, no) => setTimeout(() => no(new Error('slow')), ms));
const listed = () => (marks = marks || (async () => { const shelf = await caches.open(SHELF), at = `${BASE}files.json`; try { const r = await Promise.race([fetch(at, { cache: 'no-store' }), soon(5000)]); if (!r.ok) throw new Error(r.status); await shelf.put(at, r.clone()); const L = await r.json(); tidy(shelf, L); return L; } catch { const r = await shelf.match(at); return r ? r.json() : null; } })());
// what the host no longer has is thrown away, so the shelf does not grow with every new version
async function tidy(shelf, L) { for (const q of await shelf.keys()) { const p = q.url.slice(BASE.length); if (p && p !== 'files.json' && !/^(index|arena)\.html$/.test(p) && !(p in L)) await shelf.delete(q); } }
async function page(req, name) { marks = null; const shelf = await caches.open(SHELF), at = BASE + name; try { const r = await Promise.race([fetch(req.url, { cache: 'no-store', credentials: 'same-origin' }), soon(6000)]); if (r.ok) await shelf.put(at, r.clone()); return r; } catch { return (await shelf.match(at)) || Response.error(); } }
async function file(req, path) {
  const shelf = await caches.open(SHELF), at = BASE + path, [hit, L] = await Promise.all([shelf.match(at), listed()]), mark = L && L[path]; if (hit && (!L || hit.headers.get('x-mark') === mark)) return hit;
  const r = await fetch(req, { cache: 'no-cache' }).catch((err) => { if (hit) return hit; throw err; }); if (r === hit || !r.ok || r.status !== 200 || !mark) return r;
  lay(shelf, at, r.clone(), mark); return r;
}
async function lay(shelf, at, r, mark) { const h = new Headers(r.headers); h.delete('content-encoding'); h.delete('content-length'); h.set('x-mark', mark); try { await shelf.put(at, new Response(await r.blob(), { status: 200, headers: h })); } catch { /* the shelf is full: the game goes on without it */ } }
// the first visit runs before there is a keeper: afterwards the page says what it has fetched, and those files are laid on the shelf out of what the browser still holds, one after the other
self.addEventListener('message', (e) => { if (e.data && Array.isArray(e.data.keep)) e.waitUntil((async () => { const shelf = await caches.open(SHELF), L = await listed(); if (!L) return; for (const p of e.data.keep) { const at = BASE + p; if (p === 'index.html') { const r = await fetch(BASE, { cache: 'force-cache' }).catch(() => null); if (r && r.ok) await shelf.put(at, r); continue; } if (!L[p] || await shelf.match(at)) continue; try { const r = await fetch(at, { cache: 'force-cache' }); if (r.ok) await lay(shelf, at, r, L[p]); } catch { return; } } })()); });
self.addEventListener('fetch', (e) => {
  const q = e.request; if (q.method !== 'GET' || !q.url.startsWith(BASE) || q.headers.has('range')) return; const path = decodeURIComponent(new URL(q.url).pathname).slice(new URL(BASE).pathname.length);
  if (q.mode === 'navigate') { e.respondWith(page(q, path === 'arena.html' ? 'arena.html' : 'index.html')); return; } if (path === 'files.json' || path === 'sw.js' || path === 'meter') return; e.respondWith(file(q, path));
});
