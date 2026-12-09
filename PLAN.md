# 내보내기 분석기 MVP 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 인스타그램 공식 내보내기 ZIP을 브라우저 안에서만 분석하는 로컬 웹앱을 만든다. 화면은 요약, 맞팔, 사라진 사람, DM 관계, 보안, 스냅샷 비교, 결과 카드로 구성한다.

**Architecture:** 한 페이지짜리 Vite 앱이고, 세 층으로 나눈다.
- **입력** (`src/input/`): ZIP을 스트림으로 읽고 JSON만 꺼낸다.
- **파서** (`src/parse/`): 파일별 형식을 `ExportData` 하나로 정규화한다.
- **지표** (`src/metrics/`): 순수 함수만 둔다. 테스트는 이 층에 집중한다.

화면(`src/ui/`)은 지표 결과를 DOM으로 그리기만 한다. 스냅샷만 IndexedDB에 저장한다.

**Tech Stack:** Vite, TypeScript(strict), fflate(ZIP), vitest. Node 26 / npm 12 환경에서 확인했다.

**Spec:** [SPEC.md](SPEC.md). 매 작업마다 지키는 규칙은 [CLAUDE.md](CLAUDE.md)에 있다.

## Global Constraints

- **런타임 외부 네트워크 요청 0건.** CDN, 웹폰트, 분석 도구를 쓰지 않는다.
- **추가 의존성은 `fflate`(런타임), `vite`, `typescript`, `vitest`(개발)만.** 다른 패키지는 먼저 사용자에게 묻는다.
- **실데이터는 저장소에 넣지 않는다.**
  - 실데이터 경로: `~/Downloads/instagram-junans0boi-2026-12-07-G8ibzDXs(.zip)`, `~/Downloads/instagram-y_0urs_-2026-12-07-xe2dGWa8(.zip)`
  - fixture는 키 구조만 본뜨고 값은 지어낸다.
- **문자열 복원:** 내보내기의 모든 문자열은 UTF-8 바이트가 Latin-1 코드포인트로 들어 있다. 읽은 직후 `fixText`로 복원한다.
- **추정 표기:** 확정할 수 없는 결과에는 "추정" 배지를 붙인다. 차단·탈퇴, 사라진 사람, 언팔 목록이 해당한다.
- **차단 관련 문구:** "차단했거나 계정을 삭제·비활성화한 사람 (구분 불가)"
- **제품명:** Instagram, 인스타, Insta, gram을 쓰지 않는다. 가칭은 `팔로우노트`. 화면 하단에 "Meta·Instagram과 무관한 독립 도구"를 표기한다.
- **분석 결과 화면에는 광고나 외부 스크립트를 넣지 않는다.**
- **화면 문구의 브랜드 표기:** 영문 "Instagram"만 쓰고 한글로 옮기지 않는다. 로고와 앱 화면 캡처는 쓰지 않는다.
- **모바일 기준:** iPhone, iOS 17 이상 사파리. ZIP 전체를 메모리에 올리지 않는다.
- **커밋:** 이 폴더는 아직 git 저장소가 아니다. `git init`과 모든 커밋은 **실행 전에 사용자에게 확인**한다. 전역 규칙이다.

## Review Focus

1. **DM이 빠진 내보내기**("팔로워 및 팔로잉"만 선택): DM, 사라진 사람 화면이 멈추지 않고 "데이터 없음"과 함께 다시 받는 법을 보여야 한다. 테스트는 Task 3(`threads === null`)이 맡고, Task 9·10에서 브라우저로 확인한다.
2. **잘못된 파일**(HTML 내보내기, 페이스북 파일, 인스타와 무관한 ZIP, 손상된 ZIP): 각각 원인에 맞는 안내가 나와야 한다. 테스트는 Task 2가 맡는다.
3. **나뉜 파일**(`followers_1/2.json`, `message_1/2.json`): 합쳐서 하나로 집계돼야 한다. 테스트는 Task 3이 맡는다.
4. **영어로 받은 내보내기**: "Instagram User"와 영어 인사이트 키를 한국어와 똑같이 인식해야 한다. 테스트는 Task 3과 Task 4가 맡는다.
5. **사진·영상이 든 대용량 ZIP**: JSON이 아닌 항목은 압축을 풀지 않아야 한다. ZIP 대신 압축 푼 JSON 여러 개를 올려도 같은 결과가 나와야 한다. 테스트는 Task 2가 맡는다.
6. **아이폰에서 2~4주 뒤 재방문**: 사파리가 IndexedDB를 지웠어도 "기록 파일"로 비교할 수 있어야 한다. 테스트는 Task 7(기록 파일 왕복)이 맡고, Task 10에서 브라우저로 확인한다.
7. **ZIP 여러 개, Facebook·Instagram 통합 내보내기**: 여러 ZIP은 합쳐서 분석하고, 통합 내보내기는 Instagram으로 판별해야 한다. 테스트는 Task 2가 맡는다.

---

## 파일 구조

```
package.json  tsconfig.json  vite.config.ts  index.html  .gitignore
src/
  main.ts                 앱 시작, 파일 입력 → 파싱 → 화면
  parse/text.ts           fixText, fixDeep
  parse/types.ts          ExportData 등 공용 타입
  parse/export.ts         parseExport (파일 경로 → 파서 분배)
  input/readZip.ts        readJsonEntries, readLooseFiles
  input/classify.ts       classifyInput
  metrics/follow.ts       followStatus, vanishedThreads
  metrics/dm.ts           dmStats, groupStats, DM_DEFAULTS
  metrics/security.ts     securityReport, describeUserAgent
  metrics/compare.ts      toSnapshot, compareSnapshots
  store/snapshots.ts      saveSnapshot, loadLatestSnapshot, clearSnapshots (IndexedDB)
  ui/shell.ts             탭 내비게이션(#summary 등), 공통 배지
  ui/start.ts             업로드 + 내보내기 가이드 + FAQ
  ui/views.ts             renderSummary, renderFollow, renderVanished, renderDm, renderSecurity, renderCompare
  ui/card.ts              drawCard (Canvas → PNG)
  ui/style.css
tests/
  fixtures/build.ts       fixture 생성기 (makeExport 등)
  *.test.ts
  real.test.ts            REAL_EXPORT 환경변수가 있을 때만 실행. 개수만 출력
```

---

### Task 1: 프로젝트 뼈대와 문자열 복원

**Files:**
- Create: `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `.gitignore`, `src/parse/text.ts`, `src/main.ts`(빈 진입점)
- Test: `tests/text.test.ts`

**Interfaces:**
- Produces:
  - `fixText(s: string): string`
  - `fixDeep<T>(v: T): T`: 객체·배열 안의 문자열 값과 키를 모두 복원한다.

- [ ] **Step 1: 사용자에게 `git init` 여부와 의존성 설치를 확인받는다.** 설치 명령은 `npm i fflate` 그리고 `npm i -D vite typescript vitest`.
- [ ] **Step 2: 뼈대를 만든다.**
  - `package.json` 스크립트: `"dev": "vite"`, `"build": "tsc && vite build"`, `"test": "vitest run"`
  - `tsconfig`는 strict, 타깃은 ES2022
  - `.gitignore`에 `node_modules`, `dist`, `*.zip` 추가
- [ ] **Step 3: 실패하는 테스트를 쓴다.**

```ts
import { fixText, fixDeep } from '../src/parse/text'
const mojibake = (s: string) => String.fromCharCode(...new TextEncoder().encode(s))
test('복원', () => {
  expect(fixText(mojibake('인스타그램 사용자'))).toBe('인스타그램 사용자')
  expect(fixText('plain ascii')).toBe('plain ascii')
  expect(fixText('이미 정상')).toBe('이미 정상') // 코드포인트 > 255가 있으면 그대로 둔다
})
test('깊은 복원(키 포함)', () => {
  expect(fixDeep({ [mojibake('프로필 방문')]: [{ value: mojibake('서울') }] }))
    .toEqual({ '프로필 방문': [{ value: '서울' }] })
})
```

- [ ] **Step 4: 실패를 확인한다.** `npx vitest run tests/text.test.ts`를 실행하면 FAIL(모듈 없음)이 나와야 한다.
- [ ] **Step 5: `src/parse/text.ts`를 구현한다.**
  - 모든 코드포인트가 255 이하일 때만 바이트로 보고 `TextDecoder('utf-8', { fatal: true })`로 디코딩한다.
  - 디코딩에 실패하면 원문을 그대로 돌려준다.
- [ ] **Step 6: 통과를 확인한다.** `npx vitest run`이 PASS여야 하고, `npx vite build`가 성공해야 한다.
- [ ] **Step 7: 사용자 확인 후 커밋한다.** 메시지: `chore: 프로젝트 뼈대와 문자열 복원`

---

### Task 2: 입력 읽기와 판별

**Files:**
- Create: `src/input/readZip.ts`, `src/input/classify.ts`
- Test: `tests/input.test.ts`. fflate `zipSync`로 테스트 ZIP을 메모리에서 만든다.

**Interfaces:**
- Consumes: `fixDeep` (Task 1)
- Produces:
  - `type Progress = (readBytes: number, totalBytes: number) => void`
  - `readJsonEntries(file: Blob, onProgress?: Progress): Promise<{ names: string[]; json: Map<string, unknown> }>`
    - `names`에는 모든 항목 경로가 들어간다.
    - `json`에는 `.json` 항목만 `JSON.parse` 후 `fixDeep`을 거쳐 들어간다.
  - `readLooseFiles(files: File[]): Promise<{ names: string[]; json: Map<string, unknown> }>`
    - 키는 파일 이름이다. 낱개 파일이라 경로가 없기 때문이다.
  - `readInputs(files: File[], onProgress?: Progress): Promise<{ names: string[]; json: Map<string, unknown> }>`
    - `.zip`은 `readJsonEntries`로, `.json`은 `readLooseFiles`로 읽어 하나로 합친다. 진행률은 전체 파일 크기 합 기준이다.
    - 같은 키가 두 번 나오면 먼저 읽은 것을 쓴다. 단, `personal_information.json`의 내용이 서로 다르면 `MixedAccountsError`를 던진다(다른 계정이 섞임).
  - `type InputKind = 'instagram-json' | 'instagram-html' | 'facebook' | 'unknown'`
  - `classifyInput(names: string[]): InputKind`
  - `diagnostics(names: string[], error: string, userAgent: string): string`: "오류 정보 복사"에 쓰는 문자열. 오류 종류, 최상위 폴더 이름 목록(중복 제거), JSON 개수, 브라우저 종류만 넣는다.

- [ ] **Step 1: 실패하는 테스트를 쓴다.**
  - `JSON만 푼다`: ZIP 안에 `your_instagram_activity/media/x.mp4`(무작위 1MB)와 `connections/followers_and_following/following.json`이 있을 때
    - `json.size === 1`
    - `names.length === 2`
  - `손상된 ZIP은 CorruptZipError`: 정상 ZIP의 뒤쪽 절반을 잘라내면 `rejects.toBeInstanceOf(CorruptZipError)`
  - `classifyInput` 판별
    - `['connections/followers_and_following/followers_1.json']` → `'instagram-json'`
    - 낱개 파일 이름만 있는 `['followers_1.json', 'following.json']` → `'instagram-json'`
    - Facebook과 함께 내보낸 `['facebook_activity/x.json', 'your_instagram_activity/messages/inbox/a_1/message_1.json']` → `'instagram-json'`
    - `['connections/followers_and_following/followers_1.html']` → `'instagram-html'`
    - `['facebook_activity/x.json']` 또는 최상위 이름이 `facebook_`로 시작 → `'facebook'`
    - `['readme.txt']` → `'unknown'`
  - `낱개 파일`: `readLooseFiles([new File(['{"a":1}'], 'following.json')])`의 `json.get('following.json')`이 `{a:1}`
  - `ZIP 여러 개 합침`: 서로 다른 JSON이 든 ZIP 2개를 `readInputs`로 읽으면 `json.size === 2`
  - `다른 계정 섞임`: 내용이 다른 `personal_information.json`이 든 ZIP 2개면 `rejects.toBeInstanceOf(MixedAccountsError)`
  - `진행률`: `onProgress`의 마지막 호출에서 `readBytes === totalBytes`
  - `진단 정보`: fixture 아이디(`'abc_123'`)가 든 경로 목록으로 만든 `diagnostics` 결과에 `'abc_123'`이 없다. 최상위 폴더 이름(`'connections'`)은 있다
- [ ] **Step 2: 실패를 확인한다.** `npx vitest run tests/input.test.ts`가 FAIL이어야 한다.
- [ ] **Step 3: 구현한다.**
  - `readJsonEntries`는 fflate의 `Unzip`과 `UnzipInflate`를 쓴다. `file.stream()` 조각을 `push`하고, `onfile`에서 이름이 `.json`으로 끝날 때만 `start()`한다.
  - 스트림을 읽기 전에 `file.slice(-65557)`에서 ZIP 끝 표시(EOCD 시그니처 `0x06054b50`)를 찾는다. 없으면 `CorruptZipError`를 던진다. 파일 뒤쪽이 잘린 경우를 잡기 위해서다.
  - 스트림 처리 중 오류가 나거나 항목이 0개여도 `CorruptZipError`를 던진다. 같은 파일에서 export한다.
  - 판별 규칙은 이 순서로 본다.
    1. 경로에 `followers_and_following`, `messages/`, `personal_information` 중 하나가 있거나, 파일 이름이 Task 3 표의 파일 이름(`followers_N.json`, `following.json` 등)이면 instagram-json이다. Facebook 파일이 섞여 있어도 이게 우선이다.
    2. `.html` 항목이 있고 `.json`이 없으면 html이다.
    3. 경로의 첫 마디가 `facebook_`로 시작하거나 `facebook_activity`면 facebook이다.
    4. 나머지는 unknown이다.
  - `onProgress`는 `file.stream()` 조각을 push할 때마다 누적 바이트로 부른다.
- [ ] **Step 4: 통과를 확인한다.** `npx vitest run tests/input.test.ts`가 PASS여야 한다.
- [ ] **Step 5: 사용자 확인 후 커밋한다.** 메시지: `feat: ZIP 스트림 읽기와 입력 판별`

---

### Task 3: 파서 (`ExportData`)

**Files:**
- Create: `src/parse/types.ts`, `src/parse/export.ts`, `tests/fixtures/build.ts`
- Test: `tests/parse.test.ts`

**Interfaces:**
- Consumes: `readJsonEntries`, `readLooseFiles`의 `json` Map (Task 2)
- Produces (`src/parse/types.ts`):

```ts
export interface FollowEntry { username: string; since: number }          // since: unix 초
export interface Message { sender: string; ts: number; text?: string }    // ts: ms, 오름차순으로 정렬
export interface Thread { id: string; folder: string; box: 'inbox' | 'message_requests'
  title: string; participants: string[]; messages: Message[] }
export interface Insights { period?: string; profileVisits?: number; follows?: number; unfollows?: number }
export interface LoginEvent { kind: 'login' | 'logout'; ts: number; ip: string; userAgent: string } // ts: 초
export interface StatusEvent { ts: number; type: string }
export interface PrivacyEvent { ts: number; title: string }
export interface ProfileChange { ts: number; field: string; from: string; to: string }
export interface ActivityRow { ts: number; fields: Record<string, string> }
export interface ExportData {
  me: { username: string; name: string }     // name = DM에서 내 sender_name
  followers: FollowEntry[] | null            // null = 파일 없음
  following: FollowEntry[] | null
  threads: Thread[] | null
  insights: Insights | null
  logins: LoginEvent[] | null
  status: StatusEvent[]; privacy: PrivacyEvent[]; profileChanges: ProfileChange[]; activity: ActivityRow[]
  exportedAt: number                         // 모든 타임스탬프 중 최댓값, ms
}
export function parseExport(json: Map<string, unknown>): ExportData
export function dataRanges(d: ExportData): { kind: 'follow' | 'dm' | 'login' | 'activity'; from: number; to: number }[]  // 데이터가 있는 종류만, ms
```

**경로와 필드** (실데이터로 확인함. 낱개 파일 업로드도 지원하므로 **파일 이름으로 매칭**한다)

| 파일 | 형식 |
|---|---|
| `followers_N.json` | 배열 → `[].string_list_data[0].{value, timestamp}`. N개 파일을 합친다 |
| `following.json` | `relationships_following[].title` + `string_list_data[0].timestamp` |
| `messages/(inbox\|message_requests)/<folder>/message_N.json` | `{participants[{name}], messages[{sender_name, timestamp_ms, content?}], title}`. 실데이터는 내림차순이다. 같은 folder의 N개 파일을 합친 뒤 오름차순으로 정렬한다. `id`는 folder 끝 `_` 뒤의 숫자다. 낱개 파일은 경로가 없으므로 메시지 분석은 ZIP 입력에서만 지원한다 |
| `personal_information.json` | `profile_user[0].string_map_data.{Username, Name}.value` |
| `profiles_reached.json` | `organic_insights_reach[0].string_map_data`. 키 `프로필 방문` 또는 `Profile visits`, `기간` 또는 `Date range` |
| `audience_insights.json` | `organic_insights_audience[0].string_map_data`. 키 `팔로우`/`Follows`, `팔로우 취소`/`Unfollows`. **영어 키는 실데이터가 없어 가정한 값이다** |
| `login_activity.json` / `logout_activity.json` | `account_history_login_history[]` / `account_history_logout_history[]` → `string_map_data["IP Address"\|"Time"\|"User Agent"]`. `Time.timestamp`를 쓴다 |
| `profile_status_changes.json` | `account_history_account_active_status_changes[].string_map_data["Time"].timestamp`, `["Activation Type"].value` |
| `profile_privacy_changes.json` | `account_history_account_privacy_history[].{title, string_list_data[0].timestamp}` |
| `profile_changes.json` | `profile_profile_change[].string_map_data["Changed"\|"Previous value"\|"New value"\|"Change date"]` |
| `profile_activity.json` | 배열 `[].{timestamp, label_values[{label, value?, timestamp_value?}]}` → `fields[label] = value ?? 날짜 문자열` |

- **파일 고르기 규칙**: 파일 이름으로 후보를 찾고, 최상위 키가 표에 적힌 키(`relationships_following`, `profile_user`, `organic_insights_reach` 등)일 때만 쓴다. 경로에 `/threads/`가 들어간 파일은 Threads 앱 데이터라 건너뛴다. J 실데이터에 `your_instagram_activity/threads/following.json`(최상위 키 `text_post_app_text_post_app_following`)이 있다.
- `me.name`은 personal_information의 Name이다. 없거나 DM 발신자에 없으면, 모든 스레드에서 가장 많이 등장한 `sender_name`을 쓴다.
- 숫자 문자열(`"63"`, `"1,234"`)은 쉼표를 지우고 정수로 바꾼다. 실패하면 `undefined`로 둔다.

- [ ] **Step 1: `tests/fixtures/build.ts`를 만든다.** 위 형식대로 **지어낸 값**으로 파일 Map을 만드는 함수다.
  - `makeExport(opts)`: 옵션은 `{ followers: string[][]` (파일별로 나뉜 목록), `following`, `threads`, `lang: 'ko' | 'en'`, `omit: string[] }`
  - 문자열은 Task 1 테스트의 `mojibake`로 인코딩해 실제 내보내기와 똑같이 만든다.
- [ ] **Step 2: 실패하는 테스트를 쓴다.**
  - `팔로워 파일 2개 합침`: `[['a','b'],['c']]` → `followers.map(f=>f.username)`이 `['a','b','c']`
  - `DM 나뉜 파일 합침·오름차순`: 한 스레드를 `message_1`(ts 30,20)과 `message_2`(ts 10)로 나누면
    - `messages.map(m=>m.ts)`가 `[10,20,30]`
    - `id`가 folder 끝 숫자
  - `DM 없는 내보내기`: `omit: ['messages']`면 `threads === null`, `followers`는 배열
  - `영어 인사이트`: `lang: 'en'`이고 `Profile visits: "63"`이면 `insights.profileVisits === 63`
  - `한국어 인사이트`: `프로필 방문: "1,234"` → `1234`
  - `me.name 대체값`: personal_information이 없으면 가장 많이 보낸 발신자를 쓴다
  - `exportedAt`: 모든 타임스탬프 중 최댓값(ms)
  - `Threads 파일 무시`: Map에 `your_instagram_activity/threads/following.json`(`{text_post_app_text_post_app_following: [...]}`)이 함께 있어도 `following`은 Instagram 파일 값만 담는다. 같은 내용을 낱개 파일 키 `following.json`으로 넣으면 최상위 키가 달라 무시된다
  - `종류별 기간`: DM이 2024-01~2024-03이고 팔로우가 2020~2026이면 `dataRanges`의 `dm` 항목이 2024-01~2024-03이다. DM이 없으면 `dm` 항목이 없다
- [ ] **Step 3: 실패를 확인한다.** `npx vitest run tests/parse.test.ts`가 FAIL이어야 한다.
- [ ] **Step 4: `parseExport`를 구현한다.** 파일 이름별 작은 파서 함수로 나누고, 하나의 표로 분배한다.
- [ ] **Step 5: 통과를 확인한다.** `npx vitest run`이 전부 PASS여야 한다.
- [ ] **Step 6: 사용자 확인 후 커밋한다.** 메시지: `feat: 내보내기 파서`

---

### Task 4: 맞팔 현황과 사라진 사람

**Files:**
- Create: `src/metrics/follow.ts`
- Test: `tests/follow.test.ts`

**Interfaces:**
- Consumes: `ExportData`, `FollowEntry`, `Thread`, `Message` (Task 3)
- Produces:
  - `followStatus(followers: FollowEntry[], following: FollowEntry[]): { notFollowingBack: FollowEntry[]; fans: FollowEntry[]; mutual: FollowEntry[] }`
    - `notFollowingBack`는 내가 팔로우하는데 상대가 맞팔하지 않은 목록, `fans`는 그 반대다.
    - `since`는 각 목록의 원래 날짜를 쓴다. `mutual`은 following 쪽 날짜를 쓴다.
  - `export const VANISHED_NAMES = ['Instagram 사용자', 'Instagram User']`
  - `interface VanishedThread { threadId: string; box: Thread['box']; mine: number; theirs: number; first: number; last: number; preview: Message[] }`
  - `vanishedThreads(threads: Thread[], meName: string): VanishedThread[]`
    - 대상은 1:1 대화(참여자 2명 이하) 중 내가 아닌 발신자가 `VANISHED_NAMES`에 있는 스레드다.
    - `preview`는 마지막 5개 메시지다.
    - `last`의 내림차순으로 정렬한다.

- [ ] **Step 1: 실패하는 테스트를 쓴다.**
  - `맞팔 분류`: followers `[a,b]`, following `[b,c]`이면 notFollowingBack `[c]`, fans `[a]`, mutual `[b]`
  - `사라진 사람 한국어`: 발신자가 `['나','Instagram 사용자','나']`인 스레드는 `mine 2, theirs 1`, `preview.length === 3`
  - `영어 표기`: `'Instagram User'`도 같은 결과
  - `단체방 제외`: 참여자 3명인 스레드는 결과에 없다
  - `정상 상대 제외`: 상대 이름이 `'민지'`인 스레드는 결과에 없다
- [ ] **Step 2: 실패를 확인한다.** `npx vitest run tests/follow.test.ts`가 FAIL이어야 한다.
- [ ] **Step 3: `src/metrics/follow.ts`를 구현한다.** 집합 비교는 `Set<string>`으로 한다.
- [ ] **Step 4: 통과를 확인한다.** PASS여야 한다.
- [ ] **Step 5: 사용자 확인 후 커밋한다.** 메시지: `feat: 맞팔·사라진 사람 지표`

---

### Task 5: DM 관계 지표

**Files:**
- Create: `src/metrics/dm.ts`
- Test: `tests/dm.test.ts`

**Interfaces:**
- Consumes: `Thread`, `Message` (Task 3), `VANISHED_NAMES` (Task 4)
- Produces:

```ts
export const DM_DEFAULTS = { sessionGapHours: 6, replyCapHours: 24, driftMinMessages: 50, driftQuietDays: 90 }
export interface PartnerStats { threadId: string; partner: string; total: number; mine: number; theirs: number
  monthly: Record<string, number>          // 'YYYY-MM' → 개수, 로컬 시간대 기준
  initiatedByMe: number | null             // 세션 시작 중 내가 시작한 비율 0..1, 세션 0개면 null
  myReplyMin: number | null; theirReplyMin: number | null   // 답장 시간 중앙값(분)
  first: number; last: number; drifted: boolean }
export function dmStats(threads: Thread[], meName: string, exportedAt: number, opts?: Partial<typeof DM_DEFAULTS>): PartnerStats[]
export function groupStats(threads: Thread[], meName: string): { threadId: string; title: string; total: number; mine: number }[]
```

정의는 다음과 같다. 기준값은 Task 8에서 실데이터로 다시 확인하고, 화면에 기준을 표기한다.
- **세션**: 직전 메시지와 `sessionGapHours` 이상 떨어진 메시지, 또는 첫 메시지에서 새 세션이 시작된다. 세션 첫 메시지의 발신자가 그 세션을 시작한 사람이다.
- **답장 시간**: 발신자가 바뀌는 지점에서 이전 메시지와 현재 메시지의 시간 차이를 잰다. `replyCapHours`를 넘는 값은 제외한다. 현재 메시지가 내 것이면 내 답장 시간, 상대 것이면 상대 답장 시간이다.
- **멀어진 사람(drifted)**: `total >= driftMinMessages`이고 `exportedAt - last >= driftQuietDays`일 때다.
- `dmStats`는 1:1 대화만 계산하고, 사라진 상대(`VANISHED_NAMES`)는 제외한다. 사라진 상대는 Task 4 화면에서 다룬다. 정렬은 `total` 내림차순이다.

- [ ] **Step 1: 실패하는 테스트를 쓴다.** 시간은 ms로 정한다. `h = 3600e3`.
  - `세션 시작`: 메시지가 `나@0, 상대@1h, 상대@10h, 나@11h`이면 세션은 2개(0, 10h)이고 `initiatedByMe === 0.5`
  - `답장 중앙값`: `상대@0, 나@10분, 상대@40분, 나@30h`이면 `myReplyMin === 10`(30h 지점은 cap으로 제외), `theirReplyMin === 30`
  - `멀어짐`: 60개 메시지, `last = exportedAt - 100일`이면 `drifted === true`. 메시지가 40개면 `false`
  - `월별`: 2026-01 메시지 2개와 2026-02 메시지 1개면 `{ '2026-01': 2, '2026-02': 1 }`
  - `사라진 상대·단체방 제외`
- [ ] **Step 2: 실패를 확인한다.** `npx vitest run tests/dm.test.ts`가 FAIL이어야 한다.
- [ ] **Step 3: 구현한다.** 메시지 배열을 한 번만 훑으면서 모든 지표를 계산한다.
- [ ] **Step 4: 통과를 확인한다.** PASS여야 한다.
- [ ] **Step 5: 사용자 확인 후 커밋한다.** 메시지: `feat: DM 관계 지표`

---

### Task 6: 보안 점검 지표

**Files:**
- Create: `src/metrics/security.ts`
- Test: `tests/security.test.ts`

**Interfaces:**
- Consumes: `ExportData`의 `logins`, `status`, `privacy`, `profileChanges`, `activity` (Task 3)
- Produces:
  - `describeUserAgent(ua: string): string`
  - `interface DeviceGroup { device: string; ips: string[]; count: number; days: number; first: number; last: number; rare: boolean }`
  - `securityReport(d: ExportData, opts?: { rareMaxDays?: number }): { devices: DeviceGroup[]; events: LoginEvent[]; status: StatusEvent[]; privacy: PrivacyEvent[]; profileChanges: ProfileChange[]; activity: ActivityRow[] } | null`
    - `logins === null`이면 `null`을 돌려준다.
    - `rareMaxDays`의 기본값은 2다. 기기 그룹이 나타난 서로 다른 날짜 수가 이 값 이하면 `rare`다.
    - `devices`는 `rare`인 것을 먼저, 그다음 `last` 내림차순으로 정렬한다.
    - `events`는 시간 내림차순이다.

- [ ] **Step 1: 실패하는 테스트를 쓴다.**
  - `UA 요약`
    - `'Instagram 312.0 (iPhone14,5; iOS 17_4; ko_KR; ...)'` → `'iPhone · iOS 17 · Instagram 앱'`
    - Android 앱 UA → `'Android · Instagram 앱'`
    - 크롬 macOS UA → `'Mac · Chrome'`
    - 모르는 값 → `'알 수 없는 기기'`
  - `드문 기기`: A 기기가 10일, B 기기가 1일 나타나면 B가 `rare`이고 맨 앞에 온다
  - `로그인 기록 없음`: `null`
- [ ] **Step 2: 실패를 확인한다.** `npx vitest run tests/security.test.ts`가 FAIL이어야 한다.
- [ ] **Step 3: 구현한다.** `describeUserAgent`는 정규식 몇 개로 기기와 OS, 그리고 앱인지 브라우저인지만 뽑는다. IP로 위치를 조회하지 않는다.
- [ ] **Step 4: 통과를 확인한다.** PASS여야 한다.
- [ ] **Step 5: 사용자 확인 후 커밋한다.** 메시지: `feat: 보안 점검 지표`

---

### Task 7: 스냅샷과 비교

**Files:**
- Create: `src/metrics/compare.ts`, `src/store/snapshots.ts`
- Test: `tests/compare.test.ts`

**Interfaces:**
- Consumes: `ExportData` (Task 3), `vanishedThreads`, `VANISHED_NAMES` (Task 4)
- Produces:

```ts
export interface Snapshot { username: string; takenAt: number            // = exportedAt
  followers: string[]; following: string[]
  threads: { id: string; partner: string; vanished: boolean }[] }        // 1:1만. DM 원문은 넣지 않는다
export interface SnapshotDiff { newFollowers: string[]; unfollowed: string[]; goneBoth: string[]
  newlyVanished: { id: string; partner: string }[] }
export function toSnapshot(d: ExportData): Snapshot
export function compareSnapshots(prev: Snapshot, cur: Snapshot): SnapshotDiff
export function snapshotToJson(s: Snapshot): string                      // "기록 파일 저장"용. { format: 'followNote-snapshot', version: 1, snapshot }
export function snapshotFromJson(text: string): Snapshot                  // 형식이 다르면 InvalidSnapshotError
// store/snapshots.ts
export function saveSnapshot(s: Snapshot): Promise<void>                  // DB 'followNote', store 'snapshots', key [username, takenAt]
export function loadLatestSnapshot(username: string, before: number): Promise<Snapshot | null>
export function clearSnapshots(): Promise<void>
```

- 비교 규칙
  - `goneBoth`: 이전 followers와 following에 **모두** 있었는데 지금은 **둘 다**에 없는 사람
  - `unfollowed`: 이전 followers에 있었고 지금 followers에 없는 사람에서 `goneBoth`를 뺀 것
  - `newlyVanished`: 같은 `id`의 대화가 이전에는 `vanished=false`, 지금은 `true`인 것. `partner`는 이전 값을 쓴다.
- `partner`는 1:1 대화에서 내가 아닌 첫 참여자 이름이다.

- [ ] **Step 1: 실패하는 테스트를 쓴다.**
  - `비교`: prev followers `[a,b,c]`, following `[b,c]` / cur followers `[a,d]`, following `[]`이면
    - `newFollowers [d]`
    - `goneBoth [b,c]`
    - `unfollowed []`
  - `언팔`: prev followers `[a]`, following `[]` / cur followers `[]`이면 `unfollowed [a]`
  - `새로 사라짐`: id `'1'`이 prev `{partner:'민지', vanished:false}`, cur `{partner:'Instagram 사용자', vanished:true}`면 `newlyVanished [{id:'1', partner:'민지'}]`
  - `원문 미포함`: `JSON.stringify(toSnapshot(fixture))`에 fixture 메시지 본문 문자열이 들어 있지 않다
  - `기록 파일 왕복`: `snapshotFromJson(snapshotToJson(s))`가 `s`와 같다
  - `잘못된 기록 파일`: `snapshotFromJson('{"a":1}')`과 `snapshotFromJson('not json')`이 `InvalidSnapshotError`를 던진다
- [ ] **Step 2: 실패를 확인한다.** `npx vitest run tests/compare.test.ts`가 FAIL이어야 한다.
- [ ] **Step 3: `compare.ts`를 구현한다.** `store/snapshots.ts`는 `indexedDB.open('followNote', 1)`을 쓰는 얇은 래퍼다. 테스트하지 않고 Task 10에서 브라우저로 확인한다.
- [ ] **Step 4: 통과를 확인한다.** PASS여야 한다.
- [ ] **Step 5: 사용자 확인 후 커밋한다.** 메시지: `feat: 스냅샷 비교`

---

### Task 8: 실데이터 검증과 기준값 확정

**Files:**
- Create: `tests/real.test.ts`
- Modify: 필요하면 `src/metrics/dm.ts`의 `DM_DEFAULTS`, `src/metrics/security.ts`의 `rareMaxDays` 기본값

**Interfaces:**
- Consumes: `readJsonEntries`, `parseExport`, Task 4~7의 모든 지표 함수

- [ ] **Step 1: `tests/real.test.ts`를 쓴다.**
  - `process.env.REAL_EXPORT`가 없으면 `test.skip`한다.
  - ZIP은 `fs.openAsBlob(path)`로 열어 `readJsonEntries` → `parseExport` → 모든 지표를 실행한다.
  - 출력은 `console.log`로 **개수와 분포만** 남긴다. 아이디, 이름, 메시지 본문은 출력하지 않는다.
  - 출력 항목: followers, following, threads 수, 메시지 수, vanished 수, drifted 수, rare 기기 수, 처리 시간(ms)
- [ ] **Step 2: 두 계정으로 실행한다.**
  - 실행: `REAL_EXPORT=~/Downloads/instagram-junans0boi-2026-12-07-G8ibzDXs.zip npx vitest run tests/real.test.ts`, 같은 방식으로 y_0urs_ 계정도 실행한다.
  - 예상 결과 (SPEC §9 기준)
    - J: threads 75, 메시지 6,222, vanished가 inbox와 message_requests를 합쳐 14
    - Y: threads 43, 메시지 10,153, vanished 5
    - 오류 없이 끝나야 한다.
- [ ] **Step 3: 기준값을 확인한다.**
  - drifted, rare, initiatedByMe 분포가 상식적인지 본다. 예를 들어 rare 기기가 전체의 절반을 넘으면 기준이 너무 엄격한 것이다.
  - 조정이 필요하면 기본값을 바꾸고 Task 5·6 테스트가 여전히 PASS인지 확인한다.
  - 바꾼 값과 이유는 `DM_DEFAULTS` 옆에 한 줄 주석으로 남긴다.
- [ ] **Step 4: 사용자 확인 후 커밋한다.** 메시지: `test: 실데이터 검증과 기준값 확정`

---

### Task 9: 화면 1 — 시작, 요약, 맞팔, 사라진 사람

**Files:**
- Create: `src/ui/shell.ts`, `src/ui/start.ts`, `src/ui/views.ts`(이번 Task는 앞의 네 개 render), `src/ui/style.css`
- Test: `tests/copy.test.ts` (금지어 검사)
- Modify: `src/main.ts`, `index.html`

**Interfaces:**
- Consumes: Task 2~4
- Produces:
  - `mountShell(root: HTMLElement): { show(tab: Tab): void; content: HTMLElement }`
  - `type Tab = 'summary'|'follow'|'vanished'|'dm'|'security'|'compare'|'card'`, 해시 라우팅 `#summary` 등
  - `mountStart(root, onFiles: (current: File[], previous?: File[]) => void)`
  - `estimateBadge(): HTMLElement`: "추정" 배지
  - `renderSummary(el, d: ExportData)`, `renderFollow(el, d)`, `renderVanished(el, d)`

화면 내용 (SPEC §7.1~7.4)
- **시작 화면**
  - 드롭존과 파일 선택(`multiple`, ZIP 또는 JSON), 접혀 있는 "이전 ZIP으로 비교" 입력
  - 문구 "데이터는 이 기기 밖으로 나가지 않습니다"
  - 내보내기 가이드: JSON, 기간 "전체", DM을 원하면 "메시지" 선택, 다운로드 링크는 4일 뒤 만료
  - FAQ: 방문자 명단, 차단 확정, 남이 누른 좋아요는 **제공 불가**
- **입력 오류 안내** (`classifyInput`, `CorruptZipError`별)
  - html: "JSON 형식으로 다시 요청하세요"
  - facebook: "Instagram 데이터를 선택해 다시 받으세요"
  - 손상: "다른 브라우저(크롬·사파리)로 다시 내려받으세요. 안드로이드 네이버 앱에서 받으면 손상되는 경우가 있어요"
  - unknown: "Instagram 내보내기 파일이 아니에요"
  - 여러 계정 섞임(`MixedAccountsError`): "서로 다른 계정의 파일이 섞였어요. 한 계정 파일만 올려 주세요"
  - 모든 오류 안내 아래에 "오류 정보 복사" 버튼을 둔다. `diagnostics` 결과를 클립보드에 복사한다
- **진행 표시**: 분석 중에는 드롭존 자리에 `readInputs`의 `onProgress`로 진행 막대를 그린다
- **요약**: 아이디, 기간(가장 이른 타임스탬프 ~ `exportedAt`), `dataRanges`로 만든 종류별 기간, 팔로워·팔로잉 수, 인사이트(있을 때만) 숫자, "누가 방문했는지는 제공되지 않아요"
- **맞팔**: 세 개 탭 목록, 검색 입력, 날짜 정렬, 각 항목은 `https://www.instagram.com/<id>` 링크(`rel="noopener noreferrer"`, `target="_blank"`), 언팔 관련 목록 위에 "비활성 계정이 섞일 수 있어요" 추정 배지
- **사라진 사람**: SPEC 문구 그대로 쓰고 추정 배지를 단다. 각 카드에 받은편지함/요청, 나/상대 메시지 수, 처음·마지막 날짜, 미리보기 5줄. `threads === null`이면 "DM 데이터 없음"과 "메시지"까지 포함해 다시 받는 법을 안내한다
- 하단 고정 문구: "Meta·Instagram과 무관한 독립 도구"

- [ ] **Step 1: 구현한다.** 렌더링은 `document.createElement`와 `textContent`만 쓴다. 메시지 본문이 들어가므로 **`innerHTML`에 데이터를 넣지 않는다.**
- [ ] **Step 1-1: 금지어 검사 테스트를 추가한다.** `tests/copy.test.ts`는 `src/ui/`와 `index.html`의 원문을 읽어 금지어가 없는지 본다.
  - 금지어: `차단 확인`, `방문자 확인`, `몰래`, `인스타`(한글 브랜드 표기), `innerHTML`
  - 금지어를 넣은 임시 문자열로 검사 함수가 실패하는지 먼저 확인한다.
  - CLAUDE.md 문구 규칙을 사람이 아니라 테스트가 지키게 하기 위해서다.
- [ ] **Step 2: 브라우저로 확인한다.**
  - `npm run dev`로 띄우고 J ZIP을 올린다.
  - 네 화면이 오류 없이 그려지는지 본다. 사라진 사람이 14건이어야 한다.
  - 페이크 HTML ZIP을 넣으면 html 안내가 나와야 한다.
  - 모바일 375px 폭에서 가로 스크롤이 없어야 한다.
  - 키보드 Tab만으로 탭 이동과 파일 선택이 되고, 초점 위치가 보여야 한다.
  - 오류 화면에서 "오류 정보 복사"를 누른 결과에 아이디가 없어야 한다.
- [ ] **Step 3: 사용자 확인 후 커밋한다.** 메시지: `feat: 시작·요약·맞팔·사라진 사람 화면`

---

### Task 10: 화면 2 — DM 관계, 보안, 비교

**Files:**
- Modify: `src/ui/views.ts`(아래 render 3개 추가), `src/main.ts`, `src/ui/style.css`

**Interfaces:**
- Consumes: Task 5~7, `mountShell`, `estimateBadge` (Task 9)
- Produces:
  - `renderDm(el, d)`
  - `renderSecurity(el, d)`
  - `renderCompare(el, diff: SnapshotDiff | null, note: string | null, onClear: () => void)`
    - `note`는 비교할 수 없는 이유를 담는다. 예: 첫 분석이라 기록 없음, 이전 ZIP의 아이디가 다름. 아이디가 다른지는 `main.ts`에서 확인하고 `diff = null`로 넘긴다.

화면 내용 (SPEC §7.5~7.7)
- **DM**
  - 상대별 행: 총량, 나/상대, 먼저 말 건 비율, 답장 중앙값, 마지막 날짜
  - 행을 펼치면 월별 막대(SVG)가 나온다
  - "멀어진 사람" 섹션과 단체방 섹션을 따로 둔다
  - 기준 문구: "대화가 6시간 이상 끊기면 새 대화로 봐요" 등. 문구는 `DM_DEFAULTS` 값에서 만든다
- **보안**
  - 기기 그룹 목록(rare면 "드문 기기" 강조), 로그인 시간표
  - 비활성화, 공개 전환, 프로필 변경, 계정 활동 목록
  - 데이터가 없으면 안내한다
- **비교**
  - 흐름: 파싱 후 `loadLatestSnapshot(username, exportedAt)`로 이전 스냅샷을 찾는다. "이전 ZIP"이 있으면 그것으로 만든 스냅샷이 우선이다. 그다음 `compareSnapshots`를 실행하고 현재 스냅샷을 `saveSnapshot`한다
  - 저장은 기본값이 켜짐이고, 시작 화면에 끄는 체크박스를 둔다
  - 이전 기록이 없으면 "2~4주 뒤 다시 받아 오세요"
  - 언팔 위에 "아이디를 바꾼 계정은 언팔과 새 팔로워에 동시에 보일 수 있어요"
  - goneBoth와 newlyVanished에는 추정 배지
  - "저장된 기록 모두 삭제" 버튼은 `clearSnapshots`를 부른다
  - "기록 파일 저장" 버튼은 `snapshotToJson`으로 만든 파일을 내려받게 한다. 시작 화면의 "이전 ZIP으로 비교" 칸에서 기록 파일(`.json`)도 받는다. 우선순위는 이전 ZIP, 기록 파일, IndexedDB 순이다
  - 비교할 기록이 없으면 "사파리는 7일 동안 안 쓴 사이트의 기록을 지울 수 있어요. 기록 파일을 저장해 두세요"를 안내한다

- [ ] **Step 1: 구현한다.**
- [ ] **Step 2: 브라우저로 확인한다.**
  - J ZIP을 두 번 올리면 두 번째에 비교 결과가 비어 있어야 한다(변화 없음).
  - "이전 ZIP"으로 Y ZIP을 넣으면 아이디가 달라 비교하지 않는다는 안내가 나와야 한다.
  - 삭제 버튼을 누른 뒤 다시 올리면 첫 분석 안내가 나와야 한다.
  - 개발자도구 Application 탭의 IndexedDB에 메시지 본문이 없어야 한다.
  - 기록 파일을 저장하고 삭제 버튼을 누른 뒤, J ZIP과 기록 파일을 함께 올리면 비교 결과가 "변화 없음"이어야 한다.
- [ ] **Step 3: 사용자 확인 후 커밋한다.** 메시지: `feat: DM·보안·비교 화면`

---

### Task 11: 결과 카드와 최종 검증

**Files:**
- Create: `src/ui/card.ts`
- Modify: `src/main.ts`, `src/ui/views.ts`

**Interfaces:**
- Consumes: `followStatus`, `dmStats` 결과, `ExportData`
- Produces:
  - `drawCard(canvas: HTMLCanvasElement, data: { mutualRate: number; totalMessages: number; topHour: number; showPartner?: string }): void`
  - 카드 화면에 "PNG 저장" 버튼

- [ ] **Step 1: 카드를 구현한다.**
  - 크기는 1080×1920(스토리 비율)이다.
  - 들어갈 숫자: 맞팔률(`mutual / following`), DM 총량, 가장 활발한 시간대(내 메시지 기준 시각 최빈값)
  - 상대 아이디는 기본으로 넣지 않는다. 체크박스를 켜면 가장 많이 대화한 상대 표시 이름을 넣는다.
  - 저장은 `canvas.toBlob`으로 PNG를 만든 뒤, `navigator.canShare({ files })`가 참이면 `navigator.share`로 공유 시트를 연다. 아니면 파일로 내려받는다. 아이폰에서 사진 앱 저장과 스토리 공유를 바로 할 수 있게 하기 위해서다.
- [ ] **Step 2: 최종 검증을 한다.**
  - `npm test`가 전부 PASS여야 한다.
  - `npm run build`가 성공해야 한다.
  - `npm run preview`로 띄우고 J, Y ZIP을 각각 분석한다.
    - 개발자도구 Network 탭에서 앱 자원 로드 이후 **외부 도메인 요청이 0건**이어야 한다.
    - Y ZIP(155MB) 분석이 데스크톱 크롬에서 **10초 안에** 끝나야 한다.
  - 모바일 375px 폭에서 모든 탭을 확인한다.
  - **iPhone 실기기 사파리 테스트는 사용자가 직접 한다.** 같은 와이파이에서 `npm run dev -- --host`로 띄운다. 결과를 사용자에게 요청한다.
- [ ] **Step 3: 사용자 확인 후 커밋한다.** 메시지: `feat: 결과 카드와 최종 점검`

---

### Task 12: 다국어 (한국어·영어)

2026-12-09 사용자 요청으로 추가. 화면 언어만 바꾼다. 영어 내보내기 파일 읽기는 Task 3·4가 이미 맡았다.

**Files:**
- Create: `src/i18n.ts`
- Modify: 화면 문구가 있는 `src/ui/**`, 라벨을 만드는 `src/metrics/**`·`src/input/**`, `src/main.ts`, `index.html`

**결정 (사용자 확인):**
- 처음 언어는 브라우저 언어로 정한다(`ko*`면 한국어, 아니면 영어). 머리글 버튼으로 바꾸고, 고른 언어는 이 기기(localStorage)에 기억한다.
- 언어를 바꿔도 분석 결과는 유지한다. 현재 화면만 다시 그린다.
- 범위는 전부: 모든 탭, 시작 화면, 오류 안내와 오류 정보 복사, 결과 카드 PNG, 날짜·숫자 형식, 페이지 제목, `<html lang>`.
- 문구는 쓰는 자리에서 `L('한국어', 'English')`로 두 언어를 함께 적는다. 언어가 둘뿐이라 키 사전보다 읽기 쉽고 변경이 작다.

**영어 문구 규칙:**
- 제품명은 `FollowNote`, 설명은 "for Instagram", 바닥글은 "Not affiliated with Meta or Instagram".
- 추정 배지는 "Estimate", 제공 불가는 "Not available".
- 데이터 값("Instagram 사용자"/"Instagram User")은 파일에 있는 그대로 보여 준다.

- [ ] **Step 1:** `src/i18n.ts`(언어 상태, `L`, 날짜·숫자 형식)와 머리글 전환 버튼을 만든다.
- [ ] **Step 2:** 모든 화면 문구를 `L`로 바꾼다. 테스트는 기본값 한국어로 그대로 통과해야 한다.
- [ ] **Step 3:** 두 언어로 375px과 데스크톱에서 모든 탭을 확인한다. 언어를 바꿔도 결과가 남는지 확인한다.
- [ ] **Step 4:** 사용자 확인 후 커밋한다. 메시지: `feat: 한국어·영어 화면 전환`
