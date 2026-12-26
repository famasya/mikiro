self.addEventListener("fetch", (event) => {
  const u = new URL(event.request.url);
  if (u.origin !== self.location.origin || event.request.method !== "GET")
    return;
  if (u.pathname.startsWith("/art/"))
    event.respondWith(
      (async () => {
        const cache = await caches.open("mikiro-art-1");
        const response = await cache.match(event.request);
        if (response) return response;
        const fresh = await fetch(event.request);
        if (fresh.ok) await cache.put(event.request, fresh.clone());
        return fresh;
      })(),
    );
  else if (
    event.request.mode === "navigate" &&
    (u.pathname === "/" || u.pathname.startsWith("/match/"))
  )
    event.respondWith(
      fetch(event.request).catch(
        () =>
          new Response(
            '<html lang="id"><meta name="viewport" content="width=device-width"><title>Mikiro</title><body style="font:18px system-ui;padding:12%;background:#e8f2ff"><h1>mikiro</h1>Koneksi terputus. Waktu duel tetap berjalan.<p><a href="">Sambungkan ulang</a></p></body></html>',
            { headers: { "Content-Type": "text/html;charset=UTF-8" } },
          ),
      ),
    );
});
