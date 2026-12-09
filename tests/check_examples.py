"""모든 예제와 연습 문제 정답을 실제로 실행해 검사한다.

사용법 (프로젝트 폴더에서):
    pip install beautifulsoup4
    python tests/check_examples.py

- 예제: data-err 표시가 없는데 오류가 나면 문제로 보고
- 연습 문제: 정답 코드의 출력이 기대 출력으로 끝나지 않으면 문제로 보고
- 퀴즈: 정답 번호가 보기 범위 안인지 확인
"""
import json, os, re, sys, tempfile
from bs4 import BeautifulSoup

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

html = open(os.path.join(ROOT, "index.html"), encoding="utf-8").read()
soup = BeautifulSoup(html, "html.parser")

ns = {}
exec(open(os.path.join(ROOT, "assets", "py", "runner.py"), encoding="utf-8").read(), ns)
run = ns["__run_user"]


def clean(raw):
    return re.sub(r"\s+$", "", re.sub(r"^\n", "", raw))


def norm(s):
    return "\n".join(l.rstrip() for l in s.replace("\r", "").split("\n")).strip()


def prev_stdin(tag):
    p = tag.find_previous_sibling()
    if p is not None and p.name == "script" and "stdin" in (p.get("class") or []):
        return clean(p.string or "")
    return ""


os.chdir(tempfile.mkdtemp())
problems = []
counts = {"examples": 0, "solutions": 0, "quizzes": 0}
for sec in soup.select("section.ch"):
    cid = sec["id"]
    for s in sec.find_all("script", type="text/x-python"):
        if s.has_attr("data-static"):
            continue
        if s.find_parent("div", class_="ex"):
            continue  # starters checked separately
        code = clean(s.string or "")
        out, err = run(code, prev_stdin(s))
        counts["examples"] += 1
        if s.has_attr("data-err"):
            if not err:
                problems.append((cid, "expected error but none", code[:60]))
        elif err:
            problems.append((cid, "unexpected error", err["type"], err["msg"], code[:80]))
    for ex in sec.select("div.ex"):
        exp = ex.find("script", class_="expect")
        sol = ex.find("script", attrs={"data-sol": True})
        starter = None
        for s in ex.find_all("script", type="text/x-python"):
            if not s.find_parent("details"):
                starter = s
        stdin = prev_stdin(starter) if starter else ""
        if exp is None:
            continue
        if sol is None:
            problems.append((cid, ex["data-id"], "no solution"))
            continue
        out, err = run(clean(sol.string or ""), stdin)
        counts["solutions"] += 1
        if err:
            problems.append((cid, ex["data-id"], "solution error", err))
        elif not norm(out).endswith(norm(clean(exp.string or ""))):
            problems.append((cid, ex["data-id"], "mismatch", repr(out[-200:]), repr(clean(exp.string))))
        # the starter must not already pass
        sout, serr = run(clean(starter.string or ""), stdin)
        if not serr and norm(sout).endswith(norm(clean(exp.string or ""))) and norm(clean(exp.string or "")):
            problems.append((cid, ex["data-id"], "starter already passes"))
    for q in sec.find_all("script", class_="quiz"):
        data = json.loads(q.string)
        for item in data:
            counts["quizzes"] += 1
            assert 0 <= item["a"] < len(item["o"]), (cid, item["q"])

print(counts)
print(len(problems), "problems")
for p in problems:
    print(p)

sys.exit(1 if problems else 0)
