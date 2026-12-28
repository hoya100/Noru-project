import { KEY } from "./key.js";
import { fact, reports, setFact } from "./store.js";

const view = document.getElementById("view");
const agent = navigator.userAgent;
const APPLE = /iPhone|iPad|iPod/.test(agent) || (/Macintosh/.test(agent) && navigator.maxTouchPoints > 1);
const INSIDE = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
let install = null, drawn = "";
addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); install = e; show(); });
addEventListener("appinstalled", () => { install = null; });

// 화면 조각을 만든다. 글은 늘 글자로만 넣어서, 기사 제목에 무엇이 들어 있어도 실행되지 않는다
const el = (tag, set = {}, ...inside) => {
  const { cls, ...rest } = set, e = Object.assign(document.createElement(tag), rest);
  if (cls) e.className = cls;
  e.append(...inside.filter((x) => x !== null && x !== undefined && x !== ""));
  return e;
};
const go = (href, text, cls) => /^https:\/\//.test(href) || /^http:\/\//.test(href) ? el("a", { href, target: "_blank", rel: "noopener noreferrer", cls }, text) : el("span", { cls }, text);
const button = (text, work, cls = "do") => el("button", { type: "button", cls, onclick: work }, text);
const put = (...parts) => { view.className = ""; drawn = ""; view.replaceChildren(...parts.filter(Boolean)); };
const guide = (title, text, list, ...actions) => { put(el("img", { cls: "logo", src: "icon-192.png", alt: "" }), el("h1", {}, title), el("p", { cls: "sub" }, text), list, el("div", { cls: "actions" }, said(), ...actions)); view.className = "guide"; };
const say = (text) => { const s = view.querySelector(".said"); if (s) s.textContent = text; };
const date = (day, weekday = "long") => new Date(`${day}T00:00:00`).toLocaleDateString("ko-KR", { month: "long", day: "numeric", weekday });
const bytes = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

const worker = "serviceWorker" in navigator ? navigator.serviceWorker.register("sw.js", { type: "module", updateViaCache: "none" }).catch(() => null) : Promise.resolve(null);
navigator.serviceWorker?.addEventListener("message", (e) => {
  if (e.data === "앱인가") return e.ports[0].postMessage(INSIDE);
  if (e.data === "보고" && location.hash) location.hash = "";
  show();
});
addEventListener("hashchange", () => { drawn = ""; show(); scrollTo(0, 0); });
document.addEventListener("visibilitychange", () => { if (!document.hidden) { show(); worker.then((w) => w?.update()).catch(() => {}); } });

async function current() {
  const w = await worker;
  return (await w?.pushManager?.getSubscription().catch(() => null)) ?? null;
}

// 등록 번호: 이 휴대폰으로 알림을 보낼 주소. 받아 줄 사람에게만 보낸다
function number(sub) {
  const { endpoint, keys } = sub.toJSON();
  return "noru1." + btoa(JSON.stringify([endpoint, keys.p256dh, keys.auth])).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function turnOn() {
  try {
    if ((await Notification.requestPermission()) !== "granted") return say("알림이 막혀 있어요. 휴대폰 설정에서 노루의 알림을 켜 주세요.");
    const w = (await worker) && (await navigator.serviceWorker.ready);
    await w.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(KEY) });
    await show();
  } catch { say("알림을 켜지 못했어요. 앱을 닫았다가 다시 열어 주세요."); }
}

async function hand(text) {
  if (navigator.share) {
    try { return await navigator.share({ text }); } catch (e) { if (e.name === "AbortError") return; }
  }
  try { await navigator.clipboard.writeText(text); say("복사했어요. 초대한 사람에게 붙여 넣어 보내 주세요."); } catch { say("복사하지 못했어요. 다시 눌러 주세요."); }
}

const said = () => el("p", { cls: "said", role: "status" });
const steps = (...list) => el("ol", {}, ...list.map((x) => el("li", {}, x)));

// 노루 발자국: 많을수록 이슈와 관련이 뚜렷하다
const STEPS = { 약함: 1, 보통: 2, 강함: 3 };
const draw = (box, cls, ...paths) => {
  const make = (tag, set) => { const e = document.createElementNS("http://www.w3.org/2000/svg", tag); for (const k in set) e.setAttribute(k, set[k]); return e; };
  const e = make("svg", { viewBox: box, class: cls, "aria-hidden": "true" });
  e.append(...paths.map((d) => make("path", { d })));
  return e;
};
const hoof = (on) => draw("0 0 12 16", on ? "hoof on" : "hoof", "M5.2 1C2.4 3.2 1 6.6 1 10c0 3 1 5 2.5 5 1.3 0 1.7-1.2 1.7-3z", "M6.8 1C9.6 3.2 11 6.6 11 10c0 3-1 5-2.5 5-1.3 0-1.7-1.2-1.7-3z");
const track = (text) => el("span", { cls: "track", role: "img", ariaLabel: `이슈와 관련 ${text}` }, ...[1, 2, 3].map((n) => hoof(n <= STEPS[text])));

const TONES = { 좋음: "좋은 소식", 이름: "이름이 겹치는 종목" };
// 종목 밑에 왜 추천했는지(어떤 이슈이고 무슨 일인지)를 바로 보여 주고, 누르면 나머지가 펼쳐진다
function rows(issues) {
  const found = new Map();
  for (const x of issues) for (const s of x.stocks) found.set(s[0], [...(found.get(s[0]) ?? []), [x, s]]);
  return [...found.values()].map((list) => {
    const [name, code, how, , work] = list[0][1];
    return el("details", { cls: "stock" },
      el("summary", {}, el("h2", {}, name, code ? el("span", { cls: "code" }, code) : null), track(how),
        ...list.map(([x, s]) => el("div", { cls: "issue" }, el("b", {}, `${x.word} 이슈`), TONES[s[5]] ? el("span", { cls: "tone" }, TONES[s[5]]) : null, el("p", {}, x.news ? x.news[0] : "기사를 찾지 못했어요. 직접 검색해 보세요.")))),
      el("div", { cls: "more" },
        ...list.map(([x, s]) => el("div", {},
          el("p", {}, s[3]),
          x.late ? null : el("p", { cls: "warn" }, "장이 끝나기 전에 뜬 이슈라 이미 올랐을 수 있어요."))),
        work ? el("p", {}, `하는 일: ${work}`) : null,
        el("div", { cls: "links" },
          code ? go(`https://m.stock.naver.com/domestic/stock/${encodeURIComponent(code)}/total`, "시세 보기") : null,
          ...list.filter(([x]) => x.news && /^https?:/.test(x.news[1])).map(([x]) => go(x.news[1], list.length > 1 ? `${x.word} 기사 보기` : "기사 보기")))));
  });
}

const top = (title, side) => el("header", { cls: "top" }, el("h1", {}, title), side ? el("p", { cls: "side" }, side) : null);
const none = (text) => el("p", { cls: "none" }, text);

function report(r) {
  const list = rows(r.issues);
  return [...list,
    list.length ? null : none("좋은 소식으로 이어지는 종목이 없어요."),
    r.out?.length ? el("p", { cls: "foot" }, "나쁜 소식이거나 좋은 소식인지 분명하지 않아 뺀 종목: ", r.out.map(([s, w]) => `${s}(${w})`).join(", ")) : null,
    r.more ? el("p", { cls: "foot" }, `다 싣지 못한 이슈가 ${r.more}개 더 있어요.`) : null,
    list.length ? el("p", { cls: "foot" }, "종목을 누르면 자세히 나와요. 발자국은 이슈와 관련된 정도이고, 오를 가능성은 아니에요.") : null];
}

// 지난 보고. 누르면 그날 보고가 열린다
const log = (all) => all.map((r) => {
  const found = [...new Set(r.issues.flatMap((x) => x.stocks.map((s) => s[0])))];
  return el("a", { cls: "day", href: `#${r.day}` }, el("h2", {}, date(r.day, "short")),
    el("p", {}, found.length ? found.slice(0, 3).join(", ") + (found.length > 3 ? ` 외 ${found.length - 3}개` : "") : "추천 종목 없음"));
});

// 사람들이 많이 찾은 이슈. 추천 종목과 이어지지 않은 것도 함께 보여 준다
const news = (all) => all.slice(0, 7).map((r) => {
  const list = [...r.issues.filter((x) => x.news).map((x) => [x.word, ...x.news]), ...(r.talk ?? [])];
  return list.length ? el("section", { cls: "news" }, el("h2", {}, date(r.day, "short")), ...list.map(([word, title, href]) =>
    go(href, el("span", {}, el("b", {}, word), title), "item"))) : null;
}).filter(Boolean);

async function mine(all, sub) {
  const line = (k, v) => el("div", {}, el("dt", {}, k), el("dd", {}, v));
  return [el("dl", { cls: "me" }, line("이름", (await fact("me").catch(() => "")) || "다음 보고 때 표시돼요"), line("알림", sub ? "켜짐" : "꺼짐"),
      line("받은 보고", `${all.length}개`), all.length ? line("첫 보고", date(all.at(-1).day)) : null),
    sub ? button("등록 번호 다시 보내기", () => hand(number(sub)), "do second") : button("알림 켜기", turnOn), said(),
    el("p", { cls: "foot" }, "추천 종목과 기록은 이 휴대폰에만 저장돼요. 60일이 지난 기록은 지워져요.")];
}

const TABS = [["", "보고", "M4 5h16M4 12h16M4 19h10"], ["log", "기록", "M12 7v5l3 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z"],
  ["news", "소식", "M4 5h13v14H6a2 2 0 0 1-2-2zM17 9h3v8a2 2 0 0 1-2 2M8 9h5M8 13h5"], ["me", "내 정보", "M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM5 20c.5-3.5 3.2-5 7-5s6.5 1.5 7 5"]];
const tabs = (now) => el("nav", {}, ...TABS.map(([to, name, path]) => {
  const a = el("a", { href: `#${to}`, cls: to === now ? "on" : "" }, draw("0 0 24 24", "icon", path), name);
  if (to === now) a.setAttribute("aria-current", "page");
  return a;
}));

// 알림이 잇따라 와도 화면은 차례로 그려서, 늦게 끝난 옛 화면이 새 화면을 덮지 않게 한다
let busy = false, again = false;
async function show() {
  if (busy) { again = true; return; }
  busy = true;
  try { do { again = false; await paint(); } while (again); } finally { busy = false; }
}

async function paint() {
  const all = await reports().catch(() => []);
  if (/KAKAOTALK/i.test(agent)) return guide("인터넷 앱으로 열어 주세요", "카카오톡 안에서는 알림을 켤 수 없어요.", null,
    button("인터넷 앱으로 열기", () => { location.href = "kakaotalk://web/openExternal?url=" + encodeURIComponent(location.href); }));
  if (APPLE && !INSIDE) return guide("홈 화면에 추가해 주세요", "아이폰은 홈 화면에 추가해야 알림을 켤 수 있어요.",
    steps("화면 아래나 위의 공유 버튼을 눌러요. 네모에서 화살표가 위로 나온 모양이에요.", "‘홈 화면에 추가’를 눌러요.", "홈 화면에 생긴 노루를 열어요."));
  if (INSIDE) await setFact("app", true).catch(() => {});
  else if (await fact("app").catch(() => false)) return guide("노루 앱에서 볼 수 있어요", "홈 화면의 노루를 눌러 열어 주세요.", null, button("앱을 지웠어요", async () => { await setFact("app", false); show(); }, "do second"));
  const sub = await current();
  if (!("Notification" in window) || !("PushManager" in window)) return guide("여기서는 알림을 받을 수 없어요", "휴대폰을 최신으로 업데이트하거나, 안드로이드는 크롬으로 열어 주세요.");
  const add = install ? button("노루 앱 설치하기", async () => { await install.prompt(); install = null; show(); }, "do second") : null;
  if (!sub && !all.length) return guide("장이 열리기 전에 이슈와 관련 종목을 알려 드려요", KEY ? "평일 아침에 한 번 와요." : "아직 준비 중이에요.", null, add, KEY ? button("알림 켜기", turnOn) : null);
  if (sub && (await fact("hello").catch(() => "")) !== number(sub) && !(await arrived(number(sub)))) return guide("등록 번호를 보내 주세요", "초대한 사람이 이 번호를 넣으면 연결돼요. 연결되면 알림이 와요.", null, add, button("등록 번호 보내기", () => hand(number(sub))));

  const at = location.hash.slice(1), now = JSON.stringify([at, all, !!sub, !!install]);
  if (now === drawn) return;                                     // 펼쳐 둔 종목이 다시 그려져 닫히지 않게 한다
  const past = all.find((r) => r.day === at);
  const off = sub ? null : el("p", { cls: "warn off" }, "알림이 꺼져 있어요. ‘내 정보’에서 켤 수 있어요.");
  if (past) put(el("a", { cls: "back", href: "#log" }, "기록으로"), top(date(at, "short")), ...report(past), tabs("log"));
  else if (at === "log") put(top("기록"), ...log(all), all.length ? null : none("받은 보고가 여기에 쌓여요."), tabs(at));
  else if (at === "news") { const list = news(all); put(top("소식"), ...list, list.length ? null : none("보고가 오면 그날 사람들이 많이 찾은 이슈가 나와요."), tabs(at)); }
  else if (at === "me") put(top("내 정보"), ...await mine(all, sub), add, tabs(at));
  else put(top("아침 보고", all[0] && date(all[0].day, "short")), off, ...(all[0] ? report(all[0]) : [none("연결됐어요. 첫 보고는 평일 아침 7시 반쯤 와요.")]), add, tabs(""));
  view.className = "app";
  drawn = now;
}

// 첫 알림이 왔으면 이 번호가 등록된 것이다. 번호가 바뀌면 다시 등록해야 한다
async function arrived(mine) {
  const name = await fact("name").catch(() => "");
  if (!name) return false;
  await setFact("hello", mine);
  await setFact("name", "");
  return true;
}

show();
