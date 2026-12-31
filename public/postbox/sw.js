// Lets Postbox open without a connection and receive files shared from other apps.
// Always tries the network first, so a new version is live the moment it is deployed.
const CACHE = "postbox-2";
const SHELL = ["/postbox", "/postbox/app.css", "/postbox/app.js", "/postbox/text.js", "/postbox/store.js", "/postbox/config.js", "/postbox/vendor/supabase.js", "/postbox/manifest.webmanifest", "/postbox/icons/icon.svg"];

self.addEventListener("install", (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith("postbox-") && k !== CACHE && k !== "postbox-share").map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

async function receive(req) { // Android's share sheet posts here; the page picks it up as ?shared=1
  const form = await req.formData(), files = form.getAll("media").filter((f) => f.size), c = await caches.open("postbox-share");
  const text = [form.get("title"), form.get("text"), form.get("url")].filter(Boolean).join("\n");
  await Promise.all(files.map((f, i) => c.put(`/postbox/shared/${i}`, new Response(f))));
  await c.put("/postbox/shared/meta", new Response(JSON.stringify({ text, files: files.map((f) => ({ name: f.name, type: f.type })) })));
  return Response.redirect("/postbox?shared=1", 303);
}

self.addEventListener("fetch", (e) => {
  const { request: req } = e, url = new URL(req.url);
  if (url.origin !== location.origin) return;
  if (req.method === "POST" && url.pathname === "/postbox/share") return e.respondWith(receive(req));
  if (req.method !== "GET") return;
  // the public preview (/postbox/p) and review (/postbox/r) pages are not part of the app
  const page = req.mode === "navigate" && /^\/postbox\/?$/.test(url.pathname), key = page ? "/postbox" : url.pathname;
  if (!page && !SHELL.includes(key)) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    try { const r = await fetch(req); if (r.ok && !r.redirected) e.waitUntil(c.put(key, r.clone())); return r; }
    catch (err) { const r = await c.match(key); if (r) return r; throw err; }
  })());
});
