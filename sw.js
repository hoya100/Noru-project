// 앱을 닫아 두어도 알림을 받고, 받은 보고를 휴대폰에 적어 둔다.
import { keep, setFact } from "./store.js";

const SHELL = "noru-11", FILES = ["./", "app.js", "store.js", "key.js", "app.css", "app.webmanifest", "icon-192.png"];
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
      const r = await fetch(e.request, { cache: "no-cache" });
      if (r.ok) { const c = r.clone(); e.waitUntil(caches.open(SHELL).then((s) => s.put(e.request, c))); }
      return r;
    } catch { return (await caches.match(e.request, { ignoreSearch: true })) ?? Response.error(); }
  })());
});

async function read(data) {
  if (!data) return {};
  const bytes = new Uint8Array(await data.arrayBuffer());
  if (bytes[0] === 123) return JSON.parse(new TextDecoder().decode(bytes));
  const stream = new Response(bytes).body.pipeThrough(new DecompressionStream("deflate-raw"));
  return JSON.parse(await new Response(stream).text());
}
self.addEventListener("push", (e) => e.waitUntil((async () => {
  let n = {}, wrong = "";
  try { n = await read(e.data); } catch (x) { wrong = `읽지 못했어요: ${x.name}`; }
  try {
    // 알림이 왔다는 것은 등록됐다는 뜻이라, 내용을 못 읽어도 적어 둔다
    await setFact("name", n.name || "연결됨");
    if (n.name) await setFact("me", n.name);
    if (n.day && n.issues) await keep(n);
  } catch (x) { wrong ||= `저장하지 못했어요: ${x.name}`; }
  await self.registration.showNotification(n.title || "아침 보고", { body: n.body || `내용을 ${wrong || "받지 못했어요"}`, icon: "icon-192.png", badge: "badge.png", tag: n.day || "hello", renotify: true, lang: "ko" });
  for (const w of await self.clients.matchAll({ type: "window", includeUncontrolled: true })) w.postMessage("새 소식");
})()));
// 열려 있는 창이 설치한 앱인지 물어본다. 잠든 창은 대답하지 못한다
const inside = (w) => new Promise((ok) => {
  const c = new MessageChannel();
  c.port1.onmessage = (e) => ok(e.data === true);
  setTimeout(ok, 400, false);
  w.postMessage("앱인가", [c.port2]);
});
// 알림을 누르면 설치한 앱을 연다. 인터넷 창이 열려 있어도 그쪽으로 가지 않는다
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const yes = await Promise.all(all.map(inside)), app = all[yes.indexOf(true)];
    try { if (app && await app.focus()) return app.postMessage("보고"); } catch {}
    await self.clients.openWindow(self.registration.scope);
  })());
});
