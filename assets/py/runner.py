"""파이썬 첫걸음 · 브라우저 실행기

Pyodide 안에서 학습자 코드를 실행하고 (출력, 오류 정보)를 돌려준다.
input()은 입력값 칸의 줄을 차례로 돌려주도록 바꿔 끼운다.
"""
import sys, io, traceback

def __format_err(e, src_lines):
    name = type(e).__name__
    out = []
    line = None
    if isinstance(e, SyntaxError):
        line = e.lineno
        msg = e.msg
        out.append(f'  File "<내 코드>", line {e.lineno}')
        if e.text:
            out.append("    " + e.text.rstrip("\n"))
        out.append(f"{name}: {e.msg}")
    else:
        msg = str(e)
        frames = [f for f in traceback.extract_tb(e.__traceback__) if f.filename == "<내 코드>"]
        out.append("Traceback (most recent call last):")
        for f in frames:
            out.append(f'  File "<내 코드>", line {f.lineno}, in {f.name}')
            if f.lineno and 1 <= f.lineno <= len(src_lines):
                out.append("    " + src_lines[f.lineno - 1].strip())
        if frames:
            line = frames[-1].lineno
        out.append(f"{name}: {msg}" if msg else name)
    return {"type": name, "msg": msg, "line": line, "tb": "\n".join(out)}

def __run_user(code, stdin_text):
    buf = io.StringIO()
    lines = stdin_text.split("\n") if stdin_text else []
    if lines and lines[-1] == "":
        lines.pop()
    pos = [0]

    def _input(prompt=""):
        buf.write(str(prompt))
        if pos[0] >= len(lines):
            buf.write("\n")
            raise EOFError("입력값이 더 필요해요")
        value = lines[pos[0]]
        pos[0] += 1
        buf.write(value + "\n")
        return value

    ns = {"__name__": "__main__", "input": _input}
    old_out, old_err = sys.stdout, sys.stderr
    sys.stdout = sys.stderr = buf
    err = None
    try:
        exec(compile(code, "<내 코드>", "exec"), ns)
    except SystemExit:
        pass
    except BaseException as e:
        err = __format_err(e, code.split("\n"))
    finally:
        sys.stdout, sys.stderr = old_out, old_err
    return buf.getvalue(), err
