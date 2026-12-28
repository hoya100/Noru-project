// 받은 보고를 이 휴대폰 안에만 둔다. 앱 화면과 알림을 받는 쪽(sw.js)이 함께 쓴다.
const KEEP = 60;
const open = () => new Promise((ok, no) => {
  const r = indexedDB.open("noru", 1);
  r.onupgradeneeded = () => { r.result.createObjectStore("reports", { keyPath: "day" }); r.result.createObjectStore("facts"); };
  r.onsuccess = () => ok(r.result);
  r.onerror = () => no(r.error);
});
const run = async (name, mode, work) => {
  const db = await open();
  try {
    return await new Promise((ok, no) => {
      const t = db.transaction(name, mode), r = work(t.objectStore(name));
      t.oncomplete = () => ok(r?.result);
      t.onerror = t.onabort = () => no(t.error);
    });
  } finally { db.close(); }
};
export const fact = (k) => run("facts", "readonly", (s) => s.get(k));
export const setFact = (k, v) => run("facts", "readwrite", (s) => s.put(v, k));
export const reports = async () => (await run("reports", "readonly", (s) => s.getAll())).reverse();
export const keep = async (report) => {
  await run("reports", "readwrite", (s) => s.put(report));
  for (const r of (await reports()).slice(KEEP)) await run("reports", "readwrite", (s) => s.delete(r.day));
};
