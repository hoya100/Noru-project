// 앱을 닫아 두어도 알림을 받고, 받은 보고를 휴대폰에 적어 둔다.
import { keep, setFact } from "./store.js";

const SHELL = "noru-3", FILES = ["./", "app.js", "store.js", "key.js", "app.css", "app.webmanifest", "icon-192.png"];
self.addEventListener("install", (e) => e.waitUntil(caches.open(SHELL).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener("activate", (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith("noru-") && k !== SHELL) await caches.delete(k);
  await self.clients.claim();
})()));
// 새것을 먼저 받고, 인터넷이 끊겼을 때만 넣어 둔 것을 쓴다
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    try {
      const r = await fetch(e.request);
      if (r.ok) { const c = r.clone(); e.waitUntil(caches.open(SHELL).then((s) => s.put(e.request, c))); }
      return r;
    } catch { return (await caches.match(e.request, { ignoreSearch: true })) ?? Response.error(); }
  })());
});

async function read(data) {
  const stream = new Blob([data.arrayBuffer()]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return JSON.parse(await new Response(stream).text());
}
self.addEventListener("push", (e) => e.waitUntil((async () => {
  let n = {};
  try {
    n = await read(e.data);
    if (n.name) await setFact("name", n.name);
    if (n.day && n.issues) await keep(n);
  } catch {}
  await self.registration.showNotification(n.title || "아침 보고", { body: n.body || "눌러서 확인하세요.", icon: "icon-192.png", badge: "badge.png", tag: n.day || "hello", lang: "ko" });
  for (const w of await self.clients.matchAll({ type: "window" })) w.postMessage("새 소식");
})()));
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil((async () => {
    const [w] = await self.clients.matchAll({ type: "window" });
    return w ? w.focus() : self.clients.openWindow("./");
  })());
});
