# 파이썬 첫걸음

코딩을 처음 배우는 사람을 위한 한국어 파이썬 입문 강좌 사이트예요. 20개 장을 순서대로 읽으면서 예제를 브라우저에서 바로 실행하고, 연습 문제와 퀴즈로 확인해요. 마지막에는 보안 입문(인코딩, 암호, 해시, 정규 표현식, 로그 분석)으로 이어져요.

- 서버가 필요 없는 **정적 사이트**예요. HTML, CSS, JS 파일만 올리면 어디서든 동작해요.
- 파이썬은 [Pyodide](https://pyodide.org)(브라우저용 파이썬)로 방문자 브라우저 안에서 실행돼요.
- 진도, 고친 코드, 퀴즈 답은 방문자 브라우저의 localStorage에만 저장돼요.

## 폴더 구조

```
pyfirst/
├── index.html                 본문 전체 (목차, 첫 화면, 0~19장)
├── assets/
│   ├── css/style.css          디자인
│   ├── js/app.js              화면 동작: 목차, 편집기, 채점, 퀴즈, 노선도, 진도 저장
│   ├── js/py-worker.js        파이썬 실행 워커 (무한 반복이 생겨도 화면이 멈추지 않게)
│   ├── py/runner.py           학습자 코드를 실행하고 오류 정보를 돌려주는 파이썬 코드
│   └── favicon.svg
├── tests/check_examples.py    모든 예제와 연습 문제 정답을 실제로 실행해 검사
├── .github/workflows/pages.yml  GitHub Pages 자동 배포 설정
├── .nojekyll                  GitHub Pages가 파일을 가공하지 않게 하는 빈 파일
└── README.md
```

## 내 컴퓨터에서 미리 보기

`index.html`을 더블클릭해서 열면 **코드 실행이 되지 않아요**. 브라우저가 보안상 `file://` 주소에서는 워커와 파일 읽기를 막기 때문이에요. 폴더에서 간단한 웹 서버를 띄워서 보세요.

```bash
cd pyfirst
python -m http.server 8000      # 맥은 python3
```

브라우저에서 http://localhost:8000 을 열면 돼요.

## 배포하기

### 방법 1. GitHub Pages (자동 배포)

1. GitHub에서 새 저장소를 만들어요. 무료 계정에서 Pages를 쓰려면 **Public**이어야 해요.
2. 이 폴더의 내용을 저장소에 올려요.
   - 웹에서: 저장소 첫 화면의 **uploading an existing file**을 눌러 폴더 안의 파일과 폴더를 모두 끌어다 놓고 Commit. (`.github`, `.nojekyll`처럼 점으로 시작하는 항목은 숨김 파일이라 안 보일 수 있어요. 맥 Finder는 `Cmd + Shift + .`으로 보이게 할 수 있어요.)
   - 명령 창에서:
     ```bash
     cd pyfirst
     git init -b main
     git add .
     git commit -m "파이썬 첫걸음 첫 배포"
     git remote add origin https://github.com/<아이디>/<저장소이름>.git
     git push -u origin main
     ```
3. 저장소의 **Settings → Pages → Build and deployment → Source**를 **GitHub Actions**로 바꿔요.
4. **Actions** 탭에서 배포가 끝나면(1~2분) `https://<아이디>.github.io/<저장소이름>/` 에서 열려요.

이후로는 main 브랜치에 올릴 때마다 예제 검사(`tests/check_examples.py`)를 먼저 하고, 통과하면 자동으로 다시 배포돼요. 검사가 실패하면 배포되지 않아요.

> Actions를 쓰기 싫다면 Source를 **Deploy from a branch**, 브랜치 `main`, 폴더 `/ (root)`로 골라도 그대로 동작해요. 이때는 `.github` 폴더를 지워도 돼요.

### 방법 2. Netlify / Cloudflare Pages / Vercel

빌드 과정이 없으니 설정할 게 없어요. 빌드 명령은 비우고, 배포할 폴더(publish directory)를 저장소 루트(`/` 또는 `.`)로 두면 돼요. Netlify는 [app.netlify.com/drop](https://app.netlify.com/drop)에 `pyfirst` 폴더를 끌어다 놓기만 해도 바로 주소가 생겨요.

### 방법 3. 아무 웹 서버

폴더 전체를 그대로 올리면 돼요. `.py` 파일을 텍스트로 내려주기만 하면 되고, 특별한 서버 설정은 필요 없어요.

## 내용 고치기

- **본문**은 모두 `index.html`에 있어요. 장 하나가 `<section class="view ch" id="ch-숫자">` 하나예요.
- **예제 코드 칸**: `<script type="text/x-python">` 안에 파이썬 코드를 그대로 쓰면 실행 가능한 편집기로 바뀌어요.
  - 일부러 오류를 보여 주는 예제에는 `data-err`를 붙여요. 실행 결과가 매번 다른 예제(random 등)에는 `data-rand`를 붙여요.
  - 실행하지 않고 보여 주기만 할 코드는 `data-static`을 붙여요.
  - 입력값이 필요하면 바로 **앞에** `<script type="text/plain" class="stdin">`을 두고 한 줄에 하나씩 써요.
- **연습 문제**: `<div class="ex" data-id="장-번호">` 안에
  - 기대 출력 `<script type="text/plain" class="expect">` (학습자 출력이 이 내용으로 **끝나면** 정답 처리)
  - 시작 코드 `<script type="text/x-python">`
  - 정답 코드 `<details>` 안의 `<script type="text/x-python" data-static data-sol>`
  - 정해진 답이 없는 과제는 `data-self`를 붙이면 "다 풀었어요" 버튼이 생겨요.
- **퀴즈**: `<script type="application/json" class="quiz">`에 `[{"q": 질문, "code": 선택, "o": [보기...], "a": 정답 번호(0부터), "e": 해설}]`.
- 장을 추가하거나 지웠다면 `assets/js/app.js` 맨 위의 `PARTS`(부 구분과 장 범위)도 맞춰 주세요.
- `data-id`, 장의 `id`, 예제 순서를 바꾸면 방문자 브라우저에 저장된 진도와 고친 코드가 다른 칸에 연결될 수 있어요.

고친 뒤에는 꼭 검사를 돌려 보세요.

```bash
pip install beautifulsoup4
python tests/check_examples.py
```

`0 problems`가 나오면 모든 예제가 의도대로 실행되고, 모든 정답 코드가 기대 출력과 맞는다는 뜻이에요.

## Pyodide 직접 호스팅 (선택)

기본으로 jsDelivr CDN에서 Pyodide 0.26.4를 불러와요(처음 방문 시 약 10MB, 이후 브라우저 캐시). CDN에 기대지 않으려면 [Pyodide 릴리스](https://github.com/pyodide/pyodide/releases/tag/0.26.4)의 파일을 `assets/pyodide/`에 넣고, `assets/js/app.js` 맨 위의 `PYODIDE_URL`을 아래처럼 바꾸세요.

```js
const PYODIDE_URL = new URL("assets/pyodide/pyodide.js", location.href).href;
```

## 사용 기술

- [Pyodide 0.26.4](https://pyodide.org) (Python 3.12, MPL-2.0)
- 글꼴: IBM Plex Sans KR, JetBrains Mono (Google Fonts, OFL)
- 그 밖에는 외부 라이브러리 없이 순수 HTML, CSS, JavaScript
