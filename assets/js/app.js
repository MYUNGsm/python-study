/* 파이썬 첫걸음 · 화면 동작
 * 목차와 화면 전환, 진도 저장(localStorage), 코드 편집기와 문법 강조,
 * Pyodide 실행(웹 워커, 실패 시 메인 스레드), 오류 한국어 설명, 연습 문제 채점, 퀴즈, 학습 노선도
 */
"use strict";
{
/* ---------- 설정 ---------- */
// Pyodide를 직접 호스팅하려면 이 주소만 바꾸면 돼요 (README 참고).
const PYODIDE_URL = "https://cdn.jsdelivr.net/pyodide/v0.26.4/full/pyodide.js";
const RUNNER_URL = "assets/py/runner.py";
const WORKER_URL = "assets/js/py-worker.js";
const TIMEOUT = 8000;
const KEY = "pyfirst.v1";
const PARTS = [
  { n: "1부 · 기초 다지기", d: "출력, 변수, 연산자, 문자열, 입력", a: 0, b: 5 },
  { n: "2부 · 흐름 제어", d: "조건문, while, for", a: 6, b: 8 },
  { n: "3부 · 데이터 묶기", d: "리스트, 튜플, 딕셔너리, 집합", a: 9, b: 10 },
  { n: "4부 · 코드를 구조화하기", d: "함수, 예외 처리, 파일, 모듈, 클래스", a: 11, b: 15 },
  { n: "5부 · 실전과 보안", d: "파이썬다운 코드, 보안 맛보기, 종합 프로젝트", a: 16, b: 19 }
];

/* ---------- storage ---------- */
let S = { done: {}, ex: {}, code: {}, stdin: {}, quiz: {}, last: "" };
try { const raw = localStorage.getItem(KEY); if (raw) S = Object.assign(S, JSON.parse(raw)); } catch (e) {}
let saveT = null;
function save() { clearTimeout(saveT); saveT = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }, 250); }

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
const chapters = $$("section.ch");
const N = chapters.length;

/* ---------- highlighter ---------- */
const KW = new Set("False None True and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield".split(" "));
const BI = new Set("print input len range int float str bool list dict set tuple type sum max min sorted enumerate zip abs round open isinstance any all map filter reversed chr ord hex bin repr super object id iter next pow divmod format exit bytes self".split(" "));
const TOK = /(#[^\n]*)|([rRbBfFuU]{0,2}(?:"""[\s\S]*?(?:"""|$)|'''[\s\S]*?(?:'''|$)|"(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?))|(\b(?:0[xXoObB][\da-fA-F_]+|\d[\d_]*(?:\.\d+)?(?:[eE][+-]?\d+)?)\b)|(@\w+)|([A-Za-z_À-￿][\wÀ-￿]*)/g;
function hl(src) {
  let out = "", last = 0, m, prev = "";
  TOK.lastIndex = 0;
  while ((m = TOK.exec(src))) {
    if (m[0] === "") { TOK.lastIndex++; continue; }
    out += esc(src.slice(last, m.index));
    const t = m[0];
    if (m[1]) out += '<span class="c">' + esc(t) + "</span>";
    else if (m[2]) out += '<span class="s">' + esc(t) + "</span>";
    else if (m[3]) out += '<span class="n">' + esc(t) + "</span>";
    else if (m[4]) out += '<span class="d">' + esc(t) + "</span>";
    else if (KW.has(t)) out += '<span class="k">' + t + "</span>";
    else if (prev === "def" || prev === "class") out += '<span class="f">' + esc(t) + "</span>";
    else if (BI.has(t)) out += '<span class="b">' + t + "</span>";
    else out += esc(t);
    prev = m[5] ? t : "";
    last = TOK.lastIndex;
  }
  return out + esc(src.slice(last));
}
function clean(raw) {
  const trimmed = raw.replace(/^\n/, "").replace(/\s+$/, "");
  const blank = /\n[ \t]*\n\s*$/.test(raw) || trimmed === "";
  return trimmed + (blank ? "\n" : "");
}

/* ---------- python runtime ---------- */
let RUNNER_SRC = null;
async function getRunner() {
  if (RUNNER_SRC) return RUNNER_SRC;
  const r = await fetch(RUNNER_URL);
  if (!r.ok) throw new Error("runner.py " + r.status);
  RUNNER_SRC = await r.text();
  return RUNNER_SRC;
}
let pyReady = null, worker = null, mainRun = null, useMain = false, seq = 0;
const pending = new Map();
const stat = $("#pystat");
let statT = null;
function setStat(txt, hideAfter) {
  clearTimeout(statT);
  stat.textContent = txt;
  stat.classList.add("show");
  if (hideAfter) statT = setTimeout(() => stat.classList.remove("show"), hideAfter);
}
async function startWorker() {
  const src = await getRunner();
  return new Promise((resolve, reject) => {
    let w;
    try { w = new Worker(WORKER_URL); }
    catch (e) { reject(e); return; }
    let ok = false;
    w.onmessage = (ev) => {
      const m = ev.data;
      if (m.type === "ready") { ok = true; worker = w; resolve(); }
      else if (m.type === "fail") { w.terminate(); reject(new Error(m.err && m.err.msg)); }
      else if (m.type === "done") { const p = pending.get(m.id); if (p) { pending.delete(m.id); p(m); } }
    };
    w.onerror = (e) => { if (!ok) { if (e.preventDefault) e.preventDefault(); w.terminate(); reject(new Error(e.message || "worker")); } };
    w.postMessage({ type: "init", src, pyodideUrl: PYODIDE_URL });
  });
}
async function startMain() {
  if (!window.loadPyodide) {
    await new Promise((res, rej) => {
      const s = document.createElement("script");
      s.src = PYODIDE_URL; s.onload = res; s.onerror = () => rej(new Error("pyodide"));
      document.head.appendChild(s);
    });
  }
  const p = await window.loadPyodide();
  p.runPython(await getRunner());
  mainRun = p.globals.get("__run_user");
  useMain = true;
}
function ensurePy() {
  if (pyReady) return pyReady;
  setStat("파이썬 불러오는 중… 처음 한 번만 몇 초 걸려요");
  pyReady = startWorker()
    .catch(() => (useMain ? null : startMain()))
    .then(() => setStat("파이썬 준비 완료", 1800))
    .catch((err) => { pyReady = null; setStat("파이썬을 불러오지 못했어요. 인터넷 연결을 확인하고 다시 실행해 보세요.", 6000); throw err; });
  return pyReady;
}
function killWorker() { if (worker) { worker.terminate(); worker = null; } if (!useMain) pyReady = null; }
let stopCurrent = null;
async function runPy(code, stdin) {
  await ensurePy();
  if (useMain) {
    await new Promise((r) => setTimeout(r, 30));
    const r = mainRun(code, stdin);
    const out = r.get(0), ep = r.get(1);
    const err = ep ? ep.toJs({ dict_converter: Object.fromEntries }) : null;
    r.destroy();
    return { out, err };
  }
  return new Promise((resolve) => {
    const id = ++seq;
    const finish = (res) => { clearTimeout(timer); pending.delete(id); stopCurrent = null; resolve(res); };
    const timer = setTimeout(() => { killWorker(); finish({ out: "", err: { type: "Timeout", msg: "", line: null, tb: "" } }); }, TIMEOUT);
    pending.set(id, (m) => finish(m));
    stopCurrent = () => { killWorker(); finish({ out: "", err: { type: "Stopped", msg: "", line: null, tb: "" } }); };
    worker.postMessage({ type: "run", id, code, stdin });
  });
}

/* ---------- error help in Korean ---------- */
function helpFor(err) {
  const t = err.type, m = err.msg || "";
  const where = err.line ? `<b>${err.line}번째 줄</b> 근처를 보세요. ` : "";
  let g;
  if (t === "Timeout") return "실행이 8초를 넘어서 멈췄어요. <b>무한 반복</b>이 아닌지 확인하세요. while 조건이 언젠가 거짓이 되는지, 값을 바꾸는 코드가 빠지지 않았는지 보세요. 멈추느라 파이썬을 다시 시작해서, 앞에서 만든 파일은 지워졌어요.";
  if (t === "Stopped") return "실행을 중지했어요. 파이썬을 다시 시작해서 앞에서 만든 파일은 지워졌어요.";
  if (t === "SyntaxError") {
    if (/never closed/.test(m)) g = "여는 괄호나 대괄호를 <b>닫지 않았어요</b>. 짝을 맞춰 보세요.";
    else if (/unterminated string|unterminated triple/.test(m)) g = "따옴표를 <b>닫지 않았어요</b>. 여는 따옴표와 같은 종류로 닫아 주세요.";
    else if (/invalid character/.test(m)) g = "파이썬이 모르는 글자가 있어요. 한글 입력 상태에서 친 <b>“ ” ‘ ’ （ ）</b> 같은 기호일 가능성이 커요. 영문 입력으로 다시 쳐 보세요.";
    else if (/expected ':'/.test(m)) g = "if, for, while, def, class 줄 끝에 <b>콜론 :</b>이 빠졌어요.";
    else if (/'=='/.test(m) || /cannot assign/.test(m)) g = "비교할 때는 <b>==</b>, 값을 넣을 때는 <b>=</b>예요. 조건에 = 하나를 쓰지 않았는지 보세요.";
    else if (/unmatched/.test(m)) g = "닫는 괄호가 여는 괄호보다 많아요. 짝을 맞춰 보세요.";
    else g = "문법이 맞지 않아요. 괄호와 따옴표의 짝, 콜론(:), 기호가 영문인지, 바로 윗줄은 괜찮은지 확인하세요.";
  } else if (t === "IndentationError" || t === "TabError") {
    if (/expected an indented block/.test(m)) g = "콜론(:)으로 끝난 줄 다음에는 <b>공백 4칸 들여쓰기</b>가 필요해요.";
    else if (/unexpected indent/.test(m)) g = "들여쓸 이유가 없는 줄이 들여써져 있어요. 줄 맨 앞의 공백을 지워 보세요.";
    else g = "들여쓰기 칸 수가 맞지 않아요. 같은 블록의 줄은 똑같이 들여써야 해요(보통 4칸).";
  } else if (t === "NameError") {
    const nm = (m.match(/'([^']+)'/) || [])[1] || "";
    g = `<b>${esc(nm)}</b>라는 이름을 찾을 수 없어요. 철자와 대소문자가 맞는지, 쓰기 전에 먼저 만들었는지(대입하거나 정의했는지) 확인하세요.`;
    if (nm && nm !== nm.toLowerCase() && ["print", "input", "len", "range", "int", "str", "if", "for"].includes(nm.toLowerCase())) g += ` 혹시 소문자 <b>${esc(nm.toLowerCase())}</b>가 아닐까요?`;
    if (/Did you mean/.test(m)) g += " 파이썬이 오류 끝에 비슷한 이름을 제안해 주기도 해요.";
  } else if (t === "TypeError") {
    if (/can only concatenate str/.test(m) || /unsupported operand.*'str'/.test(m) || /must be str, not/.test(m)) g = "<b>문자열과 숫자를 + 로 바로 붙일 수 없어요.</b> <code>str()</code>로 바꾸거나, 쉼표로 출력하거나, f-string을 쓰세요.";
    else if (/does not support item assignment/.test(m)) g = "이 값은 <b>바꿀 수 없는 자료형</b>(문자열, 튜플)이에요. 새 값을 만들어 다시 대입하세요.";
    else if (/missing \d+ required positional argument/.test(m)) g = "함수에 넘겨야 할 값(인수)이 <b>모자라요</b>. 정의한 매개변수 개수와 맞춰 보세요.";
    else if (/takes \d+ positional argument/.test(m)) g = "함수에 값을 <b>너무 많이</b> 넘겼어요. 클래스 메서드라면 첫 매개변수 self를 빠뜨리지 않았는지도 보세요.";
    else if (/not callable/.test(m)) g = "함수가 아닌 것 뒤에 괄호 ()를 붙였어요. 변수 이름이 함수 이름(예: list, str)과 겹치지 않았는지 보세요.";
    else if (/not subscriptable/.test(m)) g = "대괄호 [ ]로 꺼낼 수 없는 값이에요. 그 변수에 리스트나 문자열이 맞게 들어 있는지 확인하세요.";
    else g = "<b>자료형이 맞지 않아요.</b> 계산하려는 값들이 숫자인지 문자열인지 <code>type()</code>으로 확인해 보세요.";
  } else if (t === "ValueError") {
    if (/invalid literal for int/.test(m)) g = "<b>정수로 바꿀 수 없는 글자</b>를 int()에 넣었어요. 입력값을 확인하거나 try/except로 대비하세요(12장).";
    else if (/could not convert string to float/.test(m)) g = "<b>실수로 바꿀 수 없는 글자</b>를 float()에 넣었어요.";
    else if (/unpack/.test(m)) g = "왼쪽 변수 개수와 오른쪽 값의 개수가 <b>맞지 않아요</b>.";
    else if (/not in list/.test(m)) g = "리스트에 <b>없는 값</b>을 찾거나 지우려고 했어요. 먼저 <code>in</code>으로 확인하세요.";
    else g = "자료형은 맞지만 <b>값이 올바르지 않아요</b>.";
  } else if (t === "ZeroDivisionError") g = "<b>0으로 나눌 수 없어요.</b> 나누는 수가 0이 아닌지 먼저 확인하세요.";
  else if (t === "IndexError") g = "<b>범위를 벗어난 인덱스</b>예요. 인덱스는 0부터 <code>len()-1</code>까지예요.";
  else if (t === "KeyError") g = `딕셔너리에 <b>${esc(m)}</b> 키가 없어요. <code>get()</code>이나 <code>in</code>으로 먼저 확인하세요.`;
  else if (t === "AttributeError") g = "그 값에는 <b>그런 메서드나 속성이 없어요</b>. 철자와, 변수에 든 값의 자료형을 확인하세요.";
  else if (t === "EOFError") g = "<b>input()이 가져갈 입력값이 모자라요.</b> 코드 칸 아래 <b>입력값</b> 칸에 한 줄에 하나씩 더 적어 주세요.";
  else if (t === "FileNotFoundError") g = "<b>파일이 없어요.</b> 파일 이름을 확인하고, 파일을 만드는 코드를 먼저 실행했는지 보세요. 페이지를 새로고침하면 이 사이트의 파일은 지워져요.";
  else if (t === "ModuleNotFoundError") g = "이 사이트에서는 <b>표준 라이브러리만</b> 쓸 수 있어요. 외부 라이브러리는 내 컴퓨터에서 pip으로 설치해 쓰세요. 모듈 이름 철자도 확인해 보세요.";
  else if (t === "UnboundLocalError") g = "함수 안에서 바깥 변수를 <b>바꾸려고</b> 했어요. 값은 매개변수로 받고 결과는 return으로 돌려주세요.";
  else if (t === "RecursionError") g = "함수가 자기 자신을 <b>끝없이</b> 부르고 있어요.";
  else if (t === "InternalError") g = "실행기에 문제가 생겼어요. 잠시 뒤 다시 실행하거나 페이지를 새로고침해 보세요.";
  else g = "오류 종류와 맨 아래 설명을 읽어 보세요.";
  return where + g;
}

/* ---------- runner widget ---------- */
function lineNums(txt) { const n = txt.split("\n").length; let s = ""; for (let i = 1; i <= n; i++) s += i + (i < n ? "\n" : ""); return s; }
function insertText(ta, text) {
  ta.focus();
  let ok = false;
  try { ok = document.execCommand("insertText", false, text); } catch (e) {}
  if (!ok) { ta.setRangeText(text, ta.selectionStart, ta.selectionEnd, "end"); ta.dispatchEvent(new Event("input")); }
}
async function copyText(text, btn) {
  const old = btn.textContent;
  try { await navigator.clipboard.writeText(text); btn.textContent = "복사됨"; }
  catch (e) {
    const t = document.createElement("textarea"); t.value = text; document.body.appendChild(t); t.select();
    try { document.execCommand("copy"); btn.textContent = "복사됨"; } catch (x) { btn.textContent = "복사 실패"; }
    t.remove();
  }
  setTimeout(() => { btn.textContent = old; }, 1400);
}
function makeStatic(script) {
  const code = clean(script.textContent).replace(/\n$/, "");
  const d = document.createElement("div");
  d.className = "static";
  d.innerHTML = '<pre><code>' + hl(code) + '</code></pre><button type="button">복사</button>';
  d.querySelector("button").addEventListener("click", (e) => copyText(code, e.currentTarget));
  script.replaceWith(d);
}
function makeRunner(script, key, ex) {
  const orig = clean(script.textContent);
  let stdinEl = script.previousElementSibling;
  let stdinOrig = null;
  if (stdinEl && stdinEl.matches("script.stdin")) { stdinOrig = stdinEl.textContent.replace(/^\n/, "").replace(/\s+$/, ""); stdinEl.remove(); }
  const wantsInput = stdinOrig !== null || /\binput\s*\(/.test(orig);
  const box = document.createElement("div");
  box.className = "run";
  box.innerHTML =
    '<div class="rbar"><span class="rn">' + (ex ? "내 풀이" : "예제") + '</span>' +
    '<button type="button" class="go">실행</button><button type="button" class="stop" hidden>중지</button>' +
    '<button type="button" class="rs">되돌리기</button><button type="button" class="cp">복사</button></div>' +
    '<div class="ed"><pre class="gut" aria-hidden="true"></pre><div class="area"><div class="inner"><pre aria-hidden="true"><code></code></pre>' +
    '<textarea spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off" wrap="off" aria-label="코드 편집"></textarea></div></div></div>' +
    (wantsInput ? '<div class="stdin"><label>입력값 · input()이 한 줄씩 차례로 가져가요</label><textarea spellcheck="false" autocapitalize="off" aria-label="입력값"></textarea></div>' : "") +
    '<div class="out" hidden><div class="oh">실행 결과</div><pre></pre></div>';
  script.replaceWith(box);
  const ta = $(".inner textarea", box), view = $(".inner code", box), gut = $(".gut", box);
  const out = $(".out", box), outPre = $(".out pre", box);
  const go = $(".go", box), stop = $(".stop", box);
  const sin = $(".stdin textarea", box);
  ta.id = "code-" + key;
  if (sin) sin.id = "in-" + key;
  ta.value = S.code[key] != null ? S.code[key] : orig;
  if (sin) sin.value = S.stdin[key] != null ? S.stdin[key] : (stdinOrig || "");
  const paint = () => { view.innerHTML = hl(ta.value) + (ta.value.endsWith("\n") || ta.value === "" ? " " : ""); gut.textContent = lineNums(ta.value); };
  paint();
  ta.addEventListener("input", () => { paint(); if (ta.value === orig) delete S.code[key]; else S.code[key] = ta.value; save(); });
  ta.addEventListener("scroll", () => { ta.scrollTop = 0; ta.scrollLeft = 0; });
  if (sin) sin.addEventListener("input", () => { S.stdin[key] = sin.value; save(); });
  ta.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); run(); return; }
    if (e.key === "Escape") { ta.blur(); return; }
    if (e.key === "Tab" && !e.shiftKey) { e.preventDefault(); insertText(ta, "    "); return; }
    if (e.key === "Tab" && e.shiftKey) {
      e.preventDefault();
      const v = ta.value, s = v.lastIndexOf("\n", ta.selectionStart - 1) + 1;
      const sp = (v.slice(s).match(/^ {1,4}/) || [""])[0].length;
      if (sp) { const c = ta.selectionStart; ta.setSelectionRange(s, s + sp); insertText(ta, ""); ta.setSelectionRange(Math.max(s, c - sp), Math.max(s, c - sp)); }
      return;
    }
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      const v = ta.value, s = v.lastIndexOf("\n", ta.selectionStart - 1) + 1;
      const cur = v.slice(s, ta.selectionStart);
      let ind = (cur.match(/^[ \t]*/) || [""])[0];
      if (/:\s*(#.*)?$/.test(cur)) ind += "    ";
      insertText(ta, "\n" + ind);
    }
  });
  $(".rs", box).addEventListener("click", () => {
    ta.value = orig; delete S.code[key];
    if (sin) { sin.value = stdinOrig || ""; delete S.stdin[key]; }
    save(); paint(); out.hidden = true;
    const ck = $(".check", box); if (ck) ck.remove();
  });
  $(".cp", box).addEventListener("click", (e) => copyText(ta.value, e.currentTarget));
  stop.addEventListener("click", () => { if (stopCurrent) stopCurrent(); });
  async function run() {
    if (go.disabled) return;
    go.disabled = true; go.textContent = "실행 중…"; stop.hidden = false;
    out.hidden = false; outPre.innerHTML = '<span class="empty">실행하는 중이에요…</span>';
    $$(".help,.check", box).forEach((n) => n.remove());
    let res;
    try { res = await runPy(ta.value, sin ? sin.value : ""); }
    catch (e) { res = { out: "", err: { type: "InternalError", msg: String(e), line: null, tb: "파이썬을 불러오지 못했어요. 인터넷 연결을 확인해 주세요." } }; }
    go.disabled = false; go.textContent = "실행"; stop.hidden = true;
    const o = res.out || "";
    const err = res.err;
    let html = o ? esc(o) : "";
    if (err && err.tb) html += (o && !o.endsWith("\n") ? "\n" : "") + '<span class="er">' + esc(err.tb) + "</span>";
    outPre.innerHTML = html || '<span class="empty">(출력 없음)</span>';
    if (err) {
      const h = document.createElement("div"); h.className = "help"; h.innerHTML = helpFor(err); out.appendChild(h);
    }
    if (ex && ex.expect != null) {
      const c = document.createElement("div");
      if (!err && norm(o).endsWith(norm(ex.expect))) {
        c.className = "check y"; c.textContent = "정답이에요! 기대한 결과와 똑같아요.";
        S.ex[ex.id] = true; ex.el.classList.add("solved"); save(); refresh();
      } else if (!err) {
        c.className = "check n"; c.textContent = "실행은 됐지만 기대한 결과와 달라요. 위의 '이렇게 나오면 정답' 상자와 한 줄씩, 띄어쓰기까지 비교해 보세요.";
      }
      if (c.className) out.appendChild(c);
    }
  }
  go.addEventListener("click", run);
}
function norm(s) { return String(s).replace(/\r/g, "").split("\n").map((l) => l.replace(/\s+$/, "")).join("\n").trim(); }

/* ---------- quiz ---------- */
function makeQuiz(script, chId) {
  let qs = [];
  try { qs = JSON.parse(script.textContent); } catch (e) { return; }
  const wrap = document.createElement("div");
  wrap.className = "quiz";
  S.quiz[chId] = S.quiz[chId] || {};
  qs.forEach((q, qi) => {
    const card = document.createElement("div");
    card.className = "qz";
    card.innerHTML = '<div class="qq">' + (qi + 1) + ". " + esc(q.q) + "</div>" +
      (q.code ? "<pre><code>" + hl(q.code) + "</code></pre>" : "") +
      '<div class="opts">' + q.o.map((o, oi) => '<button type="button" class="o" data-i="' + oi + '">' + esc(o) + "</button>").join("") + "</div>" +
      '<div class="ex2" hidden></div>';
    const show = (pick) => {
      $$(".o", card).forEach((b) => {
        const i = +b.dataset.i;
        b.classList.toggle("right", i === q.a && (pick === q.a || true));
        b.classList.toggle("wrong", i === pick && pick !== q.a);
        if (i !== q.a && i !== pick) b.classList.remove("right", "wrong");
      });
      const e = $(".ex2", card);
      e.hidden = false;
      e.innerHTML = (pick === q.a ? "<b>정답이에요.</b> " : "<b>아쉬워요. 정답은 " + (q.a + 1) + "번이에요.</b> ") + esc(q.e);
    };
    $$(".o", card).forEach((b) => b.addEventListener("click", () => { const i = +b.dataset.i; S.quiz[chId][qi] = i; save(); show(i); }));
    if (S.quiz[chId][qi] != null) show(S.quiz[chId][qi]);
    wrap.appendChild(card);
  });
  script.replaceWith(wrap);
}

/* ---------- chapter build ---------- */
const built = new Set();
function buildChapter(sec, idx) {
  if (built.has(sec.id)) return;
  built.add(sec.id);
  let n = 0;
  $$("div.ex", sec).forEach((exEl) => {
    const id = exEl.dataset.id;
    if (S.ex[id]) exEl.classList.add("solved");
    const expS = $("script.expect", exEl);
    const info = { id, el: exEl, expect: null };
    if (expS) {
      info.expect = expS.textContent.replace(/^\n/, "").replace(/\s+$/, "");
      const w = document.createElement("div");
      w.className = "want";
      w.innerHTML = "이렇게 나오면 정답<pre></pre>";
      w.querySelector("pre").textContent = info.expect;
      expS.replaceWith(w);
    }
    exEl._info = info;
    if (exEl.hasAttribute("data-self")) {
      const b = document.createElement("button");
      b.type = "button"; b.className = "done-b";
      b.style.minHeight = "48px"; b.style.width = "100%"; b.style.fontSize = "15px";
      const upd = () => { const on = !!S.ex[id]; b.classList.toggle("on", on); b.textContent = on ? "다 풀었어요 (다시 누르면 취소)" : "다 풀었으면 눌러 주세요"; exEl.classList.toggle("solved", on); };
      b.addEventListener("click", () => { if (S.ex[id]) delete S.ex[id]; else S.ex[id] = true; save(); upd(); refresh(); });
      exEl.appendChild(b); upd();
    }
  });
  $$('script[type="text/x-python"]', sec).forEach((s) => {
    if (s.hasAttribute("data-static")) { makeStatic(s); return; }
    const exEl = s.closest("div.ex");
    const isSol = s.closest("details");
    makeRunner(s, sec.id + "-" + (n++), exEl && !isSol ? exEl._info : null);
  });
  $$("script.quiz", sec).forEach((s) => makeQuiz(s, sec.id));
  const foot = document.createElement("div");
  foot.className = "chfoot";
  const prev = idx > 0 ? chapters[idx - 1] : null, next = idx < N - 1 ? chapters[idx + 1] : null;
  foot.innerHTML = '<button type="button" class="done-b"></button><div class="pn">' +
    (prev ? '<a href="#' + prev.id + '"><small>이전 장</small>' + esc(prev.querySelector("h1").textContent) + "</a>" : "") +
    (next ? '<a class="nx" href="#' + next.id + '"><small>다음 장</small>' + esc(next.querySelector("h1").textContent) + "</a>" : '<a class="nx" href="#home"><small>처음 화면</small>학습 노선도 보기</a>') + "</div>";
  const db = $(".done-b", foot);
  const upd = () => { const on = !!S.done[sec.id]; db.classList.toggle("on", on); db.textContent = on ? "완료한 장이에요 (다시 누르면 취소)" : "이 장을 다 공부했으면 눌러서 완료 표시"; };
  db.addEventListener("click", () => { if (S.done[sec.id]) delete S.done[sec.id]; else S.done[sec.id] = true; save(); upd(); refresh(); });
  upd();
  sec.appendChild(foot);
}

/* ---------- toc, map, progress ---------- */
function buildToc() {
  const toc = $("#toc");
  toc.innerHTML = PARTS.map((p) => "<h3>" + esc(p.n) + "</h3><ol>" +
    chapters.slice(p.a, p.b + 1).map((c, i) => '<li data-ch="' + c.id + '"><a href="#' + c.id + '"><span class="num">' + (p.a + i) + "</span><span>" + esc(c.dataset.title) + "</span></a></li>").join("") +
    "</ol>").join("");
}
function nextChapter() { const c = chapters.find((s) => !S.done[s.id]); return c || null; }
function refresh() {
  const doneN = chapters.filter((c) => S.done[c.id]).length;
  const exN = Object.keys(S.ex).length;
  $("#progTxt").textContent = doneN + " / " + N + "장 완료";
  $("#mprog").textContent = doneN + " / " + N + "장";
  $("#progFill").style.width = (doneN / N * 100) + "%";
  $$("#toc li").forEach((li) => li.classList.toggle("done", !!S.done[li.dataset.ch]));
  const nx = nextChapter();
  const cb = $("#contBtn");
  if (doneN === 0) { cb.textContent = "0장부터 시작하기"; cb.href = "#ch-0"; }
  else if (nx) { const i = chapters.indexOf(nx); cb.textContent = "이어서 공부하기: " + i + "장 " + nx.dataset.short; cb.href = "#" + nx.id; }
  else { cb.textContent = "모든 장을 끝냈어요"; cb.href = "#ch-19"; }
  $("#homeStat").textContent = doneN + "장 완료 · 연습 문제 " + exN + "개 해결";
  $("#parts").innerHTML = PARTS.map((p) => {
    const cs = chapters.slice(p.a, p.b + 1);
    const d = cs.filter((c) => S.done[c.id]).length;
    return '<a href="#' + cs[0].id + '"><span class="pt">' + esc(p.n) + '</span><span class="pd">' + p.a + "~" + p.b + "장 · " + esc(p.d) + '</span><span class="pc">' + d + " / " + cs.length + "</span></a>";
  }).join("");
  drawMap();
}
const mapEl = $("#map");
function drawMap() {
  const W = mapEl.clientWidth;
  if (!W) return;
  const cols = W < 460 ? 4 : W < 700 ? 5 : 7;
  const rows = Math.ceil(N / cols);
  const padX = W < 460 ? 34 : 48, rh = W < 460 ? 92 : 100, top = 34;
  const H = top + (rows - 1) * rh + 64;
  mapEl.style.height = H + "px";
  const step = (W - padX * 2) / (cols - 1);
  const pos = chapters.map((c, i) => {
    const r = Math.floor(i / cols), k = i % cols;
    const col = r % 2 === 0 ? k : cols - 1 - k;
    return [padX + col * step, top + r * rh];
  });
  const cur = nextChapter();
  let segs = "", dots = "";
  for (let i = 0; i < N - 1; i++) {
    const [x1, y1] = pos[i], [x2, y2] = pos[i + 1];
    let d;
    if (y1 === y2) d = `M${x1} ${y1}L${x2} ${y2}`;
    else { const bx = x1 + (x1 > W / 2 ? 1 : -1) * Math.min(rh * 0.55, padX - 8); d = `M${x1} ${y1}C${bx} ${y1} ${bx} ${y2} ${x2} ${y2}`; }
    const on = S.done[chapters[i].id] && S.done[chapters[i + 1].id];
    segs += `<path d="${d}" fill="none" stroke="${on ? "#ffd43b" : "var(--line)"}" stroke-width="9" stroke-linecap="round"/>`;
  }
  const small = W < 460;
  chapters.forEach((c, i) => {
    const [x, y] = pos[i];
    const done = !!S.done[c.id], isCur = cur === c;
    const fill = done ? "#ffd43b" : isCur ? "var(--blue)" : "var(--bg)";
    const stroke = done ? "#ffd43b" : "var(--blue)";
    const tc = done ? "#14213a" : isCur ? "#fff" : "var(--blue)";
    const label = esc(c.dataset.short);
    dots += `<a href="#${c.id}" aria-label="${i}장 ${esc(c.dataset.title)}${done ? " 완료" : ""}">` +
      (isCur ? `<circle class="pulse" cx="${x}" cy="${y}" r="24" fill="none" stroke="var(--blue)" stroke-width="2"/>` : "") +
      `<circle cx="${x}" cy="${y}" r="${small ? 15 : 17}" fill="${fill}" stroke="${stroke}" stroke-width="3"/>` +
      `<text x="${x}" y="${y + 5}" text-anchor="middle" font-size="${small ? 13 : 14}" font-weight="700" fill="${tc}">${i}</text>` +
      `<text x="${x}" y="${y + (small ? 36 : 40)}" text-anchor="middle" font-size="13" fill="var(--ink)" style="paint-order:stroke;stroke:var(--soft);stroke-width:4px">${label}</text></a>`;
  });
  mapEl.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${segs}${dots}</svg>`;
}
const mapRO = new ResizeObserver(() => drawMap());
mapRO.observe(mapEl);

/* ---------- routing ---------- */
const nav = $("#nav"), scrim = $("#scrim"), menuBtn = $("#menuBtn");
function setDrawer(open) { nav.classList.toggle("open", open); scrim.classList.toggle("open", open); menuBtn.setAttribute("aria-expanded", open ? "true" : "false"); }
menuBtn.addEventListener("click", () => setDrawer(!nav.classList.contains("open")));
scrim.addEventListener("click", () => setDrawer(false));
function route() {
  const h = location.hash.slice(1);
  const idx = chapters.findIndex((c) => c.id === h);
  $$(".view").forEach((v) => { v.hidden = true; });
  $$("#toc a").forEach((a) => a.removeAttribute("aria-current"));
  if (idx >= 0) {
    const sec = chapters[idx];
    buildChapter(sec, idx);
    sec.hidden = false;
    const a = $('#toc a[href="#' + sec.id + '"]'); if (a) a.setAttribute("aria-current", "page");
    S.last = sec.id; save();
    document.title = idx + "장 " + sec.dataset.title + " · 파이썬 첫걸음";
    ensurePy().catch(() => {});
  } else {
    $("#home").hidden = false;
    document.title = "파이썬 첫걸음";
    drawMap();
  }
  setDrawer(false);
  window.scrollTo(0, 0);
}
window.addEventListener("hashchange", route);
buildToc();
refresh();
route();
}
