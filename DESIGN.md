# 디자인 규칙

토큰은 `src/ui/style.css`의 `:root`, 부품은 `src/ui/components.ts`에 있다. 새 화면은 이 둘만 써서 만든다.

## 토큰

| 종류 | 토큰 | 규칙 |
|---|---|---|
| 색 | `--color-canvas` 바탕, `--color-raised` 면, `--color-text`, `--color-muted`, `--color-border` | 바탕 60 / 면 30 / 강조 10. 면은 1px `--color-border`로 나누고 그림자는 `--shadow-soft`(투명도 0.06)만 |
| 강조 | `--color-accent` 하나 | 주 버튼, 현재 탭, 링크, 초점에만. 넓은 배경에 쓰지 않는다 |
| 상태 | `--color-estimate-*` "추정", `--color-error-*` 오류 | 다른 뜻에 빌려 쓰지 않는다 |
| 간격 | `--space-1`~`--space-7` (4·8·12·16·24·32·48px) | 임의 px 금지 |
| 글자 | `--text-meta` 12 · `--text-secondary` 14 · `--text-body` 16 · `--text-h3/h2/h1` · `--text-stat` | 12px은 날짜·바닥글 같은 부가 정보만. 굵기는 400/500/600 셋만 |
| 모양 | `--radius-sm` 버튼, `--radius` 면, `--radius-pill` 배지, `--tap` 44px | 누르는 것은 높이 44px 이상 |

- 글꼴은 시스템 글꼴 스택(`--font-sans`)만 쓴다. 웹폰트, 외부 이미지, CDN을 넣지 않는다.
- 글자 대비는 4.5:1 이상. 새 색 조합을 넣으면 대비를 계산해 주석에 적는다.
- 라이트 모드만 있다(`color-scheme: light`). 다크 모드는 토큰 값만 바꿔 붙일 수 있게 색을 모두 토큰으로 쓴다.

## 부품 (`components.ts`)

| 함수 | 쓰임 |
|---|---|
| `h(tag, { class, text, attrs, on }, ...children)` | 모든 DOM 생성. 문자열은 텍스트 노드로 들어간다 |
| `estimateBadge(reason?)` | 확정할 수 없는 결과(차단·탈퇴, 사라진 사람, 언팔 목록 등)에 **반드시** 붙인다. 근거는 옆에 글로도 쓴다 |
| `unavailableBadge()` | 데이터에 없는 기능(방문자 명단 등). "준비 중"이라고 쓰지 않는다 |
| `badge(text, tone)` | 그 밖의 작은 표시(받은편지함/요청 등) |
| `button(label, onClick, 'primary' \| 'secondary' \| 'quiet')` | 화면당 primary는 하나 |
| `stat(label, value, note?)` + `statGrid(...)` | 큰 숫자 지표. `value`가 null이면 "데이터 없음" |
| `list(items, row, { label, empty? })` | 테두리 있는 목록, 줄 사이 구분선. 비면 `empty`(없으면 기본 빈 상태) |
| `emptyState(title, body?, action?)` | 무엇이 없는지 + 왜/어떻게 다시 받는지 |
| `errorBox(title, body, ...actions)` | `role=alert`. 사용자를 탓하지 않고 다시 하는 법을 말한다 |
| `viewTitle(text)` | 탭 화면의 h2. 탭을 바꾸면 여기로 초점이 간다 |
| `panel(...children)` | 테두리 있는 면 |

## 사용 규칙

- DOM은 `h()`·`createElement`·`textContent`로만 만든다. `innerHTML`은 금지이고 `tests/copy.test.ts`가 검사한다.
- 탭은 해시 링크(`#summary` 등)와 `aria-current="page"`로 만든다. 아직 없는 탭은 보이지 않는다(`main.ts`의 `VIEWS`에 넣으면 나타난다).
- 키보드: 초점 고리는 전역 `:focus-visible` 하나만 쓴다. `outline: none`은 프로그램 초점(`tabindex=-1`)에만.
- 375px 폭에서 가로 스크롤이 없어야 한다. 본문 폭은 `--content-width`(40rem).
- 문구: 브랜드는 영문 "Instagram"만. 금지어(차단 확인, 방문자 확인, 몰래, 한글 브랜드 표기)는 테스트가 막는다.
