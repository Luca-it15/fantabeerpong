// Only handle app navigation. Authentication, API requests and user data stay online.
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.mode !== "navigate" || url.origin !== self.location.origin || url.pathname !== "/") return;
  event.respondWith(fetch(event.request).catch(() => new Response(
    `<!doctype html><html lang="it"><meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Fanta Beer Pong</title>
    <body style="margin:0;display:grid;place-items:center;min-height:100dvh;background:#f0f8ff;color:#102f36;font:16px system-ui">
    <main style="padding:24px;text-align:center"><h1>Fanta Beer Pong</h1>
    <p>Connessione assente. Riconnettiti per vedere il torneo.</p>
    <button style="font:inherit;background:#087879;color:white;border:0;border-radius:12px;padding:14px 28px" onclick="location.reload()">Riprova</button></main></body></html>`,
    { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } }
  )));
});
