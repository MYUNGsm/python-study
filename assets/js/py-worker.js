/* 파이썬 첫걸음 · 파이썬 실행 워커
 * 화면이 멈추지 않도록 Pyodide를 별도 스레드에서 돌린다.
 * 무한 반복이 생기면 app.js가 이 워커를 종료하고 새로 만든다.
 */
"use strict";
let runFn = null;
self.onmessage = async (ev) => {
  const m = ev.data;
  try {
    if (m.type === "init") {
      self.importScripts(m.pyodideUrl);
      const py = await self.loadPyodide();
      py.runPython(m.src);
      runFn = py.globals.get("__run_user");
      self.postMessage({ type: "ready" });
      return;
    }
    if (m.type === "run") {
      const r = runFn(m.code, m.stdin || "");
      const out = r.get(0);
      const ep = r.get(1);
      let err = null;
      if (ep !== undefined && ep !== null) {
        err = ep.toJs({ dict_converter: Object.fromEntries });
        if (ep.destroy) ep.destroy();
      }
      r.destroy();
      self.postMessage({ type: "done", id: m.id, out, err });
    }
  } catch (x) {
    const msg = String((x && x.message) || x);
    self.postMessage({ type: m.type === "init" ? "fail" : "done", id: m.id, out: "", err: { type: "InternalError", msg, line: null, tb: msg } });
  }
};
