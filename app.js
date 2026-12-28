import { KEY } from "./key.js";
import { fact, reports, setFact } from "./store.js";

const view = document.getElementById("view");
const agent = navigator.userAgent;
const APPLE = /iPhone|iPad|iPod/.test(agent) || (/Macintosh/.test(agent) && navigator.maxTouchPoints > 1);
const INSIDE = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
let install = null, chosen = "";
addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); install = e; show(); });
addEventListener("appinstalled", () => { install = null; });

// 화면 조각을 만든다. 글은 늘 글자로만 넣어서, 기사 제목에 무엇이 들어 있어도 실행되지 않는다
const el = (tag, set = {}, ...inside) => {
  const { cls, ...rest } = set, e = Object.assign(document.createElement(tag), rest);
  if (cls) e.className = cls;
  e.append(...inside.filter((x) => x !== null && x !== undefined && x !== ""));
  return e;
};
const go = (href, text, cls) => /^https:\/\//.test(href) || /^http:\/\//.test(href) ? el("a", { href, target: "_blank", rel: "noopener noreferrer", cls }, ...[text].flat()) : el("span", { cls }, ...[text].flat());
const button = (text, work, cls = "do") => el("button", { type: "button", cls, onclick: work }, text);
const put = (...parts) => { view.className = ""; view.replaceChildren(...parts.filter(Boolean)); };
const guide = (title, text, list, ...actions) => { put(el("img", { cls: "logo", src: "icon-192.png", alt: "" }), el("h1", {}, title), el("p", { cls: "sub" }, text), list, el("div", { cls: "actions" }, said(), ...actions)); view.className = "guide"; };
const say = (text) => { const s = view.querySelector(".said"); if (s) s.textContent = text; };
const date = (day, weekday = "long") => new Date(`${day}T00:00:00`).toLocaleDateString("ko-KR", { month: "long", day: "numeric", weekday });
const bytes = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

const worker = "serviceWorker" in navigator ? navigator.serviceWorker.register("sw.js", { type: "module", updateViaCache: "none" }).catch(() => null) : Promise.resolve(null);
navigator.serviceWorker?.addEventListener("message", () => show());
document.addEventListener("visibilitychange", () => document.hidden || show());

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
const level = (text) => el("span", { cls: "level" }, el("span", { cls: "track" }, ...[1, 2, 3].map((n) => hoof(n <= STEPS[text]))), el("span", {}, el("span", { cls: "unseen" }, "이슈와 관련 "), text));

function stock([name, code, how, , work], reasons) {
  const head = [el("h2", {}, name), code ? draw("0 0 8 14", "more", "M1 1l6 6-6 6") : null, level(how)];
  return el("div", { cls: "stock" },
    code ? go(`https://m.stock.naver.com/domestic/stock/${encodeURIComponent(code)}/total`, head, "name") : el("div", { cls: "name" }, ...head.filter(Boolean)),
    work ? el("p", { cls: "work" }, work) : null,
    ...reasons.map((x) => el("p", { cls: "why" }, x)));
}

// 종목을 먼저, 바로 밑에 관련 이슈를 적는다. 같은 이슈로 묶인 종목은 모아서 기사를 한 번만 보여 준다
function groups(issues) {
  const found = new Map(), same = new Map();
  for (const x of issues) for (const s of x.stocks) found.set(s[0], [...(found.get(s[0]) ?? []), [x, s]]);
  for (const list of found.values()) {
    const key = list.map(([x]) => issues.indexOf(x)).join();
    same.set(key, [...(same.get(key) ?? []), list]);
  }
  return [...same.values()].map((lists) => el("section", { cls: "group" },
    ...lists.map((list) => stock(list[0][1], list.map(([, s]) => s[3]))),
    ...lists[0].map(([x]) => el("dl", { cls: "issue" },
      el("dt", {}, "이슈"), el("dd", {}, el("b", {}, x.word)),
      el("dt", {}, "기사"), el("dd", {}, x.news ? go(x.news[1], x.news[0], "news") : "찾지 못했어요. 직접 검색해 보세요."),
      ...(x.late ? [] : [el("dt", {}, "주의"), el("dd", { cls: "warn" }, "장이 끝나기 전에 뜬 이슈라 이미 올랐을 수 있어요.")])))));
}

function report(all) {
  const r = all.find((x) => x.day === chosen) ?? all[0];
  const pick = all.length > 1 ? el("label", { cls: "pick" }, el("select", { ariaLabel: "날짜 고르기", onchange: (e) => { chosen = e.target.value; show(); scrollTo(0, 0); } },
    ...all.map((x) => el("option", { value: x.day, selected: x === r }, date(x.day, "short")))), draw("0 0 14 8", "more", "M1 1l6 6 6-6")) : el("p", { cls: "pick" }, date(r.day, "short"));
  const count = new Set(r.issues.flatMap((x) => x.stocks.map((s) => s[0]))).size;
  return [el("header", { cls: "top" }, el("h1", {}, "아침 보고"), pick,
    el("p", { cls: "sub" }, count ? `추천 종목 ${count}개` : "추천 종목 없음")),
    ...groups(r.issues),
    count ? null : el("p", { cls: "none" }, "종목과 이어지는 이슈가 없었어요."),
    count ? el("footer", {}, r.more ? el("p", {}, `다 싣지 못한 이슈가 ${r.more}개 더 있어요.`) : null,
      el("p", {}, "발자국이 많을수록 이슈와 관련이 뚜렷해요. 오를 가능성은 아니에요."),
      el("p", {}, "종목을 누르면 시세가 열려요. 사기 전에 이미 올랐는지 확인하세요.")) : null];
}

async function show() {
  const all = await reports().catch(() => []);
  if (/KAKAOTALK/i.test(agent)) return guide("인터넷 앱으로 열어 주세요", "카카오톡 안에서는 알림을 켤 수 없어요.", null,
    button("인터넷 앱으로 열기", () => { location.href = "kakaotalk://web/openExternal?url=" + encodeURIComponent(location.href); }));
  if (APPLE && !INSIDE) return guide("홈 화면에 추가해 주세요", "아이폰은 홈 화면에 추가해야 알림을 켤 수 있어요.",
    steps("화면 아래나 위의 공유 버튼을 눌러요. 네모에서 화살표가 위로 나온 모양이에요.", "‘홈 화면에 추가’를 눌러요.", "홈 화면에 생긴 노루를 열어요."));
  const sub = await current();
  if (!("Notification" in window) || !("PushManager" in window)) return guide("여기서는 알림을 받을 수 없어요", "휴대폰을 최신으로 업데이트하거나, 안드로이드는 크롬으로 열어 주세요.");
  const add = install ? button("홈 화면에 추가", async () => { await install.prompt(); install = null; show(); }, "do second") : null;
  if (!sub) return guide(all.length ? "알림이 꺼져 있어요" : "장이 열리기 전에 이슈와 관련 종목을 알려 드려요", KEY ? "평일 아침에 한 번 와요." : "아직 준비 중이에요.", null, add, KEY ? button("알림 켜기", turnOn) : null);
  const mine = number(sub);
  if ((await fact("hello").catch(() => "")) !== mine && !(await arrived(mine))) return guide("등록 번호를 보내 주세요", "초대한 사람이 이 번호를 넣으면 연결돼요. 연결되면 알림이 와요.", null, add, button("등록 번호 보내기", () => hand(mine)));
  if (!all.length) return guide("연결됐어요", "첫 보고는 평일 아침 7시 33분쯤 와요.");
  put(...report(all));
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
