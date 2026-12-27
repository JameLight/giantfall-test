// The keeper of files on the phone: what has come once is not fetched twice, and the game opens without a signal.
// It never shows an old game: the page itself always comes from the host when there is one, and with it the list of all files with their marks (files.json, client/files-list.mjs). A file whose mark has changed is fetched anew.
// Until 27 Dec 2026 a file could be laid here that was not the one its mark named: a player who had been here on the 23rd got the style and the game of that day under today's marks, and from his second visit on he stood before an old, dead screen ("เหมือนบักติดของเก่าที่ลืมเอาออกไหม").
// Now nothing is laid down before its own bytes have been compared with its mark, and that whole shelf is thrown away (titanth-1; the pages do it too, before anything else).
const PAGES = ['arena.html', 'privacy.html'];   // every page but the game itself has its own place on the shelf: laid in the place of the game, it would be what opens without a signal
const SHELF = 'titanth-2', BASE = new URL('./', self.location).href; let marks = null, quiet = false;   // quiet: the page itself had to come off the shelf, for nobody answers out there. Then nothing is waited for: what lies here is given at once, and what does not is given up after four seconds, or one missing picture would hold the whole game (tools/old-visitor.py shelf)
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => { for (const k of await caches.keys()) if (k !== SHELF) await caches.delete(k); await self.clients.claim(); })()));
const soon = (ms) => new Promise((ok, no) => setTimeout(() => no(new Error('slow')), ms));
const listed = () => (marks = marks || (async () => { const shelf = await caches.open(SHELF), at = `${BASE}files.json`; try { if (quiet) throw new Error('quiet'); const r = await Promise.race([fetch(at, { cache: 'no-store' }), soon(5000)]); if (!r.ok) throw new Error(r.status); await shelf.put(at, r.clone()); const L = await r.json(); tidy(shelf, L); return L; } catch { const r = await shelf.match(at); return r ? r.json() : null; } })());
// what the host no longer has is thrown away, so the shelf does not grow with every new version
async function tidy(shelf, L) { for (const q of await shelf.keys()) { const p = q.url.slice(BASE.length); if (p && p !== 'files.json' && !/^(index|arena|privacy)\.html$/.test(p) && !(p in L)) await shelf.delete(q); } }
async function page(req, name) { marks = null; quiet = false; const shelf = await caches.open(SHELF), at = BASE + name; try { const r = await Promise.race([fetch(req.url, { cache: 'no-store', credentials: 'same-origin' }), soon(6000)]); if (r.ok) await shelf.put(at, r.clone()); return r; } catch { quiet = true; return (await shelf.match(at)) || Response.error(); } }
async function file(req, path) {
  const shelf = await caches.open(SHELF), at = BASE + path, asked = new URL(req.url).search, hit = await shelf.match(at); if (hit && /^\?v=[0-9a-f]{6,8}$/.test(asked) && hit.headers.get('x-asked') === asked) return hit;   // the page names the very file it was made with, and here it lies
  const L = await listed(), mark = L && L[path]; if (hit && (!L || hit.headers.get('x-mark') === mark)) return hit;
  const out = fetch(req, { cache: 'no-cache' }), r = await (quiet ? Promise.race([out, soon(4000)]) : out).catch((err) => { if (hit) return hit; throw err; }); if (r === hit || !r.ok || r.status !== 200 || !mark) return r;
  lay(shelf, at, r.clone(), mark, asked); return r;
}
// is this the file the mark was made from (client/files-list.mjs)? Only then is it laid down
const itself = async (bytes, mark) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)).slice(0, 4)].map((v) => v.toString(16).padStart(2, '0')).join('') === mark;
async function lay(shelf, at, r, mark, asked = '') { try { const bytes = await r.arrayBuffer(); if (!(await itself(bytes, mark))) return false; const h = new Headers(r.headers); h.delete('content-encoding'); h.delete('content-length'); h.set('x-mark', mark); h.set('x-asked', asked); await shelf.put(at, new Response(bytes, { status: 200, headers: h })); return true; } catch { return false; /* the shelf is full: the game goes on without it */ } }
// the first visit runs before there is a keeper: afterwards the page says what it has fetched, and those files are laid on the shelf out of what the browser still holds, one after the other
self.addEventListener('message', (e) => { if (e.data && Array.isArray(e.data.keep)) e.waitUntil((async () => { const shelf = await caches.open(SHELF), L = await listed(); if (!L) return; for (const u of e.data.keep) { const p = u.split('?')[0], at = BASE + p; if (p === 'index.html') { const r = await fetch(BASE, { cache: 'no-cache' }).catch(() => null); if (r && r.ok) await shelf.put(at, r); continue; } if (!L[p] || await shelf.match(at)) continue; try { for (const cache of ['force-cache', 'no-cache']) { const r = await fetch(BASE + u, { cache }); if (r.ok && await lay(shelf, at, r, L[p], u.slice(p.length))) break; } } catch { return; } } })()); });
self.addEventListener('fetch', (e) => {
  const q = e.request; if (q.method !== 'GET' || !q.url.startsWith(BASE) || q.headers.has('range')) return; const path = decodeURIComponent(new URL(q.url).pathname).slice(new URL(BASE).pathname.length);
  if (q.mode === 'navigate') { e.respondWith(page(q, PAGES.includes(path) ? path : 'index.html')); return; } if (path === 'files.json' || path === 'sw.js' || path === 'meter' || path === 'world.json') return;
  e.respondWith(file(q, path));   // all but these four: the list of files, the keeper itself, the meter, and where the shared world stands today (world.json)
});
