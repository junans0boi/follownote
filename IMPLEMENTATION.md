# IMPLEMENTATION — 기능별 구현 명세와 순서

작성: 2026-12-08 · 상태: 초안 (승인 전)

이 문서는 모든 기능을 **기능 단위**로 쪼개서, 무엇을 어떤 순서로 어떻게 만들지 적는다. to-spec, wayfinder, to-tickets의 입력으로 쓴다.

**문서 관계**

| 문서 | 역할 |
|---|---|
| [SPEC.md](SPEC.md) | 무엇을 만드는가. 충돌하면 SPEC이 이긴다 |
| [PRODUCT.md](PRODUCT.md) | 왜 만드는가, 수익, 법적 쟁점, 열린 결정 |
| [PLAN.md](PLAN.md) | MVP(P0)의 작업 순서. Task 1~11, TDD 단계와 테스트 값 |
| 이 문서 | 기능별 구현 방법, 전체 순서(P0~P2), 의존 관계, 결정 게이트 |

---

## 0. 읽는 법

**ID 규칙**

| 접두사 | 영역 | 위치 |
|---|---|---|
| `IN` | 입력 읽기와 판별 | `src/input/` |
| `PA` | 파서 | `src/parse/` |
| `ME` | 지표 계산 | `src/metrics/` |
| `ST` | 저장 | `src/store/`, `src/metrics/compare.ts` |
| `UI` | 화면 | `src/ui/`, `src/main.ts` |
| `QA` | 검증과 품질 | `tests/` |
| `PUB` | 공개 사이트와 배포 | 아직 없음 (P1) |
| `EX` | 확장 기능 | P2 |
| `D` | 결정 게이트. 사람이 정해야 다음으로 갈 수 있는 것 | 6장 |

**단계**
- **P0**: MVP. 로컬에서만 돈다. PLAN Task 1~11이 구현한다.
- **P1**: 공개 준비. D1, D2 결정 뒤에 시작한다.
- **P2**: 확장. 공개 뒤 반응을 보고 고른다.

**항목 형식**: 각 기능은 아래 칸을 가진다. 해당 없는 칸은 뺀다.
- **의존**: 먼저 끝나야 하는 ID. 티켓의 blocking edge가 된다.
- **PLAN**: P0이면 대응하는 PLAN Task
- **사용자 가치**: 왜 필요한가
- **데이터**: 읽는 파일과 필드
- **구현**: 모듈, 함수, 방법
- **엣지 케이스**: 실데이터나 조사로 확인한 함정
- **완료 기준**: 테스트나 확인 방법. 이게 통과해야 끝난다

**모든 기능에 공통으로 적용되는 규칙** (CLAUDE.md 요약)
- 분석 앱의 네트워크 요청은 0건이다.
- 화면 렌더링은 `createElement`와 `textContent`만 쓴다. 데이터를 `innerHTML`에 넣지 않는다.
- 확정할 수 없는 결과에는 **추정** 배지, 데이터에 없는 기능은 "제공 불가".
- 화면 문구의 브랜드는 영문 "Instagram"만 쓴다.
- 실데이터는 저장소에 넣지 않는다. 테스트는 지어낸 fixture로 한다.

---

## 1. 전체 순서

### 1.1 마일스톤

| 마일스톤 | 기능 | 끝났다는 기준 |
|---|---|---|
| **M0 기반** | QA-01, PA-01 | `npm test`와 `npm run build`가 통과한다 |
| **M1 입력과 파서** | IN-01~05, PA-02~07 | 두 계정 ZIP이 `ExportData`로 읽힌다(Task 8 수치) |
| **M2 지표** | ME-01~05, ST-01~02 | 모든 지표 테스트가 통과하고 실데이터 기준값이 정해진다 |
| **M3 화면** | UI-01~10 | 7개 탭이 두 계정으로 오류 없이 그려진다 |
| **M4 MVP 마감** | QA-02~04 | 네트워크 0건, 10초 이내, 375px, 아이폰 실기기 확인 |
| ── 결정 게이트 D1, D2 ── | | 겸업 확인, 수익 방향 |
| **M5 공개 준비** | PUB-01~08 | 도메인에 배포되고 처리방침과 약관이 붙는다 |
| **M6 확장** | EX-* | D6에서 고른 것부터 |

### 1.2 의존 관계

```
QA-01 ─► PA-01 ─► IN-01 ─► IN-02 ─► IN-03
                     │                 │
                     └──────► PA-02~07 ◄┘
                                 │
        ┌────────────┬───────────┼────────────┬─────────────┐
        ▼            ▼           ▼            ▼             ▼
      ME-01       ME-02       ME-03        ME-05         ST-01 ─► ST-02
        │            │        ME-04          │             │
        └─────┬──────┴──────────┴────────────┘             │
              ▼                                            │
           QA-02 (실데이터 검증, 기준값)                      │
              │                                            │
              ▼                                            │
           UI-01 ─► UI-02 ─► UI-03~06 ─► UI-07~08 ─► UI-09 ◄┘
                                                    │
                                                    ▼
                                         UI-10 ─► QA-03 ─► QA-04
                                                    │
                                          [D1, D2 결정]
                                                    ▼
                         PUB-01 ─► PUB-02 ─► PUB-03 ─► PUB-04 ─► PUB-05
                                                             └► PUB-06~08
```

- PA-02~07은 서로 의존하지 않는다. 순서와 상관없이 만들 수 있다.
- ME-01~05도 서로 독립이다. 단, ME-03(DM)과 ST-01(스냅샷)은 ME-02의 `VANISHED_NAMES`를 쓴다.
- UI-03~08은 UI-01·02(틀과 시작 화면)만 끝나면 서로 독립이다.

---

## 2. P0 — 입력 (IN)

### IN-01 ZIP 스트림 읽기
- **의존**: PA-01 · **PLAN**: Task 2
- **사용자 가치**: 사진·영상이 든 155MB ZIP도 아이폰에서 멈추지 않고 읽는다.
- **구현**: `readJsonEntries(file, onProgress?)` in `src/input/readZip.ts`
  1. `file.slice(-65557)`에서 ZIP 끝 표시(EOCD, `0x06054b50`)를 찾는다. 없으면 `CorruptZipError`. 다운로드가 중간에 끊긴 파일을 여기서 잡는다.
  2. fflate `Unzip` + `UnzipInflate`를 등록하고, `file.stream()`의 조각을 `push`한다.
  3. `onfile`에서 이름이 `.json`으로 끝날 때만 `start()`한다. 나머지 항목은 압축을 풀지 않는다.
  4. 항목마다 조각을 모아 `TextDecoder`로 문자열을 만들고 `JSON.parse` → `fixDeep`.
  5. 조각을 push할 때마다 누적 바이트로 `onProgress`를 부른다.
  6. 스트림 오류나 항목 0개면 `CorruptZipError`.
- **엣지 케이스**
  - 실데이터 J는 항목 662개 중 JSON이 153개다. 나머지는 사진·영상이다.
  - 안드로이드 네이버 앱으로 받으면 ZIP이 손상되는 사례가 있다(TrackFollows 후기).
- **완료 기준**: Task 2의 `JSON만 푼다`, `손상된 ZIP은 CorruptZipError`, `진행률` 테스트

### IN-02 낱개 JSON과 여러 파일 합치기
- **의존**: IN-01 · **PLAN**: Task 2
- **사용자 가치**: 구글 드라이브 등에서 압축을 풀어 JSON만 올리는 사용자, 큰 내보내기를 여러 ZIP으로 받은 사용자도 분석할 수 있다.
- **구현**
  - `readLooseFiles(files)`: 키는 파일 이름이다.
  - `readInputs(files, onProgress?)`: `.zip`과 `.json`을 나눠 읽고 Map 하나로 합친다. 진행률은 전체 크기 합 기준이다.
  - 같은 키가 또 나오면 먼저 읽은 것을 쓴다. `personal_information.json`의 내용이 다르면 `MixedAccountsError`.
- **엣지 케이스**
  - 낱개 파일은 경로가 없어서 DM을 분석할 수 없다. DM 탭은 "ZIP으로 올려야 DM을 볼 수 있어요"를 안내한다.
  - Instagram 내보내기가 여러 ZIP으로 나뉘는지는 확인하지 못했다(조사 결과 없음). 합치기는 비용이 작아서 미리 지원한다.
- **완료 기준**: Task 2의 `낱개 파일`, `ZIP 여러 개 합침`, `다른 계정 섞임` 테스트

### IN-03 입력 판별
- **의존**: IN-02 · **PLAN**: Task 2
- **사용자 가치**: 잘못 받은 파일을 올렸을 때 원인과 해결 방법을 바로 알려준다. TrackFollows는 이 안내로 분석 성공률을 28%에서 50%로 올렸다.
- **구현**: `classifyInput(names)`. 순서대로 본다.
  1. Instagram 경로(`followers_and_following`, `messages/`, `personal_information`)나 알려진 파일 이름이 있으면 `instagram-json`. Facebook 파일이 섞여도 이게 우선이다.
  2. `.html`만 있으면 `instagram-html`
  3. 최상위가 `facebook_`이면 `facebook`
  4. 나머지는 `unknown`
- **엣지 케이스**
  - Accounts Center에서 Facebook과 Instagram을 함께 내보내면 두 데이터가 한 ZIP에 섞인다.
  - Instagram 내보내기 형식의 기본값이 HTML이라 HTML 파일이 많이 올라온다.
- **완료 기준**: Task 2의 `classifyInput` 판별 테스트 6개

### IN-04 오류 안내 문구
- **의존**: IN-03, UI-02 · **PLAN**: Task 9
- **구현**: 오류 종류별로 원인과 해결 방법을 한 문단씩 보여준다.

| 오류 | 문구 |
|---|---|
| `instagram-html` | JSON 형식으로 다시 요청하세요 |
| `facebook` | Instagram 데이터를 선택해 다시 받으세요 |
| `CorruptZipError` | 다른 브라우저(크롬·사파리)로 다시 내려받으세요. 안드로이드 네이버 앱에서 받으면 손상되는 경우가 있어요 |
| `MixedAccountsError` | 서로 다른 계정의 파일이 섞였어요. 한 계정 파일만 올려 주세요 |
| `unknown` | Instagram 내보내기 파일이 아니에요 |

- **완료 기준**: Task 9 브라우저 확인(가짜 HTML ZIP을 넣으면 html 안내가 나온다)

### IN-05 오류 정보 복사
- **의존**: IN-03 · **PLAN**: Task 2(함수), Task 9(버튼)
- **사용자 가치**: 앱은 아무것도 보내지 않으므로 실패 원인을 알 방법이 없다. 사용자가 직접 보내 줄 수 있게 한다.
- **구현**: `diagnostics(names, error, userAgent)`
  - 넣는 것: 오류 종류, 최상위 폴더 이름(중복 제거), JSON 개수, 브라우저 종류
  - 넣지 않는 것: 아이디, 이름, 스레드 폴더 이름, 메시지 본문
  - 버튼을 누르면 `navigator.clipboard.writeText`로 복사한다.
- **완료 기준**: Task 2의 `진단 정보` 테스트(fixture 아이디가 결과에 없다)

---

## 3. P0 — 파서 (PA)

모든 파서는 `parseExport(json: Map<string, unknown>): ExportData` 하나로 묶인다. 파일 이름으로 후보를 찾고, **최상위 키까지 확인**한 뒤 파서에 넘긴다. 경로에 `/threads/`가 있으면 건너뛴다.

### PA-01 문자열 복원
- **의존**: QA-01 · **PLAN**: Task 1
- **구현**: `fixText(s)`: 모든 코드포인트가 255 이하일 때만 바이트로 보고 `TextDecoder('utf-8', { fatal: true })`로 디코딩한다. 실패하면 원문을 돌려준다. `fixDeep(v)`는 객체의 키와 값 문자열을 모두 복원한다.
- **엣지 케이스**: 이미 정상인 한글(코드포인트 > 255)은 그대로 둔다. 라틴 문자만 있는 정상 문자열도 디코딩 실패로 원문이 유지된다.
- **완료 기준**: Task 1의 `복원`, `깊은 복원(키 포함)` 테스트

### PA-02 팔로우 파서
- **의존**: PA-01 · **PLAN**: Task 3
- **데이터**
  - `connections/followers_and_following/followers_N.json`: 배열 → `[].string_list_data[0].{value, timestamp}`. N개 파일을 합친다.
  - `connections/followers_and_following/following.json`: `relationships_following[].title`과 `string_list_data[0].timestamp`
- **엣지 케이스**: Threads의 `your_instagram_activity/threads/following.json`(최상위 키 `text_post_app_text_post_app_following`)과 이름이 같다.
- **완료 기준**: Task 3의 `팔로워 파일 2개 합침`, `Threads 파일 무시` 테스트

### PA-03 DM 파서
- **의존**: PA-01 · **PLAN**: Task 3
- **데이터**: `your_instagram_activity/messages/(inbox|message_requests)/<folder>/message_N.json` → `{participants[{name}], messages[{sender_name, timestamp_ms, content?}], title}`
- **구현**
  - 같은 folder의 N개 파일을 합친 뒤 `ts` 오름차순으로 정렬한다(실데이터는 내림차순).
  - `id`는 folder 끝 `_` 뒤의 숫자다.
  - `box`는 경로의 `inbox` 또는 `message_requests`다.
- **엣지 케이스**
  - 폴더 이름은 아이디가 아니라 표시 이름의 로마자다. 팔로워 아이디와 맞출 수 없다.
  - 사라진 상대의 폴더는 `instagramsayongja_<숫자>`다.
  - 메시지가 없으면 `threads === null`(파일 없음)과 `[]`(대화 0개)를 구분한다.
- **완료 기준**: Task 3의 `DM 나뉜 파일 합침·오름차순`, `DM 없는 내보내기` 테스트. Task 8에서 J 75개·6,222건, Y 43개·10,153건

### PA-04 인사이트 파서
- **의존**: PA-01 · **PLAN**: Task 3
- **데이터**: `logged_information/past_instagram_insights/profiles_reached.json`, `audience_insights.json`의 `string_map_data`
- **엣지 케이스**: 키가 내보내기 언어로 바뀐다. 한국어 `프로필 방문`, `기간`, `팔로우`, `팔로우 취소` / 영어 `Profile visits`, `Date range`, `Follows`, `Unfollows`(영어 인사이트 키는 실데이터가 없어 가정한 값이다). 숫자는 쉼표를 지우고 정수로 바꾼다.
- **완료 기준**: Task 3의 `영어 인사이트`, `한국어 인사이트` 테스트

### PA-05 보안·계정 기록 파서
- **의존**: PA-01 · **PLAN**: Task 3
- **데이터** (`security_and_login_information/login_and_profile_creation/`)
  - `login_activity.json`, `logout_activity.json`: `string_map_data["IP Address"|"Time"|"User Agent"]`
  - `profile_status_changes.json`: 비활성화·재활성화
  - `profile_privacy_changes.json`: 공개·비공개 전환
  - `profile_activity.json`: `label_values` 형식. 라벨이 현지화돼 있다
  - `personal_information/personal_information/profile_changes.json`: 이전 값과 새 값
- **완료 기준**: Task 3 테스트, Task 8에서 오류 없이 끝남

### PA-06 내 정보와 기준 시각
- **의존**: PA-02, PA-03 · **PLAN**: Task 3
- **구현**
  - `me.username`, `me.name`은 `personal_information.json`의 `profile_user[0].string_map_data`에서 읽는다. Name이 없거나 DM 발신자에 없으면 가장 많이 보낸 `sender_name`으로 대신한다.
  - `exportedAt`은 모든 타임스탬프 중 최댓값(ms)이다.
- **엣지 케이스**: Threads의 `personal_information.json`(최상위 키 `text_post_app_text_post_app_profile`)과 이름이 같다.
- **완료 기준**: Task 3의 `me.name 대체값`, `exportedAt` 테스트

### PA-07 종류별 데이터 기간
- **의존**: PA-02~05 · **PLAN**: Task 3
- **사용자 가치**: 내보낼 때 기간을 "전체"가 아니라 짧게 골랐으면 DM과 로그인 기록이 잘린다. 요약 화면에서 이걸 드러낸다.
- **구현**: `dataRanges(d)` → 데이터가 있는 종류(`follow`, `dm`, `login`, `activity`)마다 가장 이른·늦은 시각
- **완료 기준**: Task 3의 `종류별 기간` 테스트

---

## 4. P0 — 지표 (ME)

전부 순수 함수다. 입력이 같으면 결과가 같고, DOM이나 저장소를 건드리지 않는다.

### ME-01 맞팔 현황
- **의존**: PA-02 · **PLAN**: Task 4
- **구현**: `followStatus(followers, following)` → `{ notFollowingBack, fans, mutual }`. `Set<string>`으로 비교한다. `mutual`의 날짜는 following 쪽을 쓴다.
- **엣지 케이스**: 비활성화한 계정은 목록에서 빠져 "맞팔 아님"처럼 보일 수 있다 → 화면에 **추정** 배지와 안내
- **완료 기준**: Task 4의 `맞팔 분류` 테스트

### ME-02 사라진 사람
- **의존**: PA-03 · **PLAN**: Task 4
- **구현**: `vanishedThreads(threads, meName)`
  - 대상: 참여자 2명 이하이고, 내가 아닌 발신자가 `VANISHED_NAMES = ['Instagram 사용자', 'Instagram User']`에 있는 스레드
  - 결과: 받은편지함/요청, 나·상대 메시지 수, 처음·마지막 시각, 마지막 메시지 5개
  - `last` 내림차순 정렬
- **엣지 케이스**: 차단, 계정 삭제, 비활성화를 구분할 수 없다. 문구는 "차단했거나 계정을 삭제·비활성화한 사람 (구분 불가)"
- **완료 기준**: Task 4 테스트 5개. Task 8에서 J 14건, Y 5건

### ME-03 DM 관계
- **의존**: PA-03, ME-02 · **PLAN**: Task 5
- **구현**: `dmStats(threads, meName, exportedAt, opts?)`. 메시지 배열을 한 번만 훑는다.
  - **세션**: 직전 메시지와 `sessionGapHours`(기본 6시간) 이상 떨어지면 새 세션이다. 세션 첫 발신자가 시작한 사람이다. `initiatedByMe` = 내가 시작한 세션 비율
  - **답장 시간**: 발신자가 바뀌는 지점의 시간 차이. `replyCapHours`(기본 24시간)를 넘으면 제외한다. 나와 상대 각각 중앙값(분)
  - **월별**: 로컬 시간대 기준 `YYYY-MM` → 개수
  - **멀어진 사람**: `total >= 50`이고 `exportedAt - last >= 90일`
  - 1:1만 계산하고, 사라진 상대는 제외한다(ME-02가 다룬다). `total` 내림차순
- **엣지 케이스**: 기준값은 Task 8에서 실데이터로 확인하고, 화면에 기준을 문장으로 적는다.
- **완료 기준**: Task 5의 `세션 시작`, `답장 중앙값`, `멀어짐`, `월별`, `사라진 상대·단체방 제외` 테스트

### ME-04 단체방
- **의존**: PA-03 · **PLAN**: Task 5
- **구현**: `groupStats(threads, meName)` → 참여자 3명 이상인 방의 제목, 총량, 내 메시지 수
- **완료 기준**: Task 5 테스트

### ME-05 보안 점검
- **의존**: PA-05 · **PLAN**: Task 6
- **구현**
  - `describeUserAgent(ua)`: 정규식으로 기기, OS, 앱/브라우저만 뽑는다. 예: `'iPhone · iOS 17 · Instagram 앱'`, `'Mac · Chrome'`, `'알 수 없는 기기'`
  - `securityReport(d, opts?)`: 기기별로 묶어 IP 목록, 횟수, 나타난 날짜 수, 처음·마지막을 계산한다. 날짜 수가 `rareMaxDays`(기본 2) 이하면 드문 기기다. 드문 기기를 먼저, 그다음 최근 순
  - 로그인 기록이 없으면 `null`
- **엣지 케이스**: IP로 위치를 조회하지 않는다(외부 요청 금지). J는 로그인 561건, Y는 39건이라 분포가 많이 다르다. Task 8에서 기준을 확인한다.
- **완료 기준**: Task 6의 `UA 요약`, `드문 기기`, `로그인 기록 없음` 테스트

---

## 5. P0 — 저장 (ST)

### ST-01 스냅샷 생성과 비교
- **의존**: PA-02, PA-03, ME-02 · **PLAN**: Task 7
- **구현**
  - `toSnapshot(d)`: 팔로워·팔로잉 아이디, 1:1 대화의 `{id, partner, vanished}`. DM 본문은 넣지 않는다.
  - `compareSnapshots(prev, cur)`
    - `newFollowers`: 지금만 있는 팔로워
    - `goneBoth`: 이전에 팔로워와 팔로잉 **모두**에 있었는데 지금은 **둘 다**에 없는 사람 → **추정**(차단 또는 계정 삭제)
    - `unfollowed`: 이전 팔로워에서 빠진 사람 중 `goneBoth`가 아닌 사람
    - `newlyVanished`: 같은 대화 ID가 이전에는 정상, 지금은 사라짐
- **엣지 케이스**
  - 대화 ID가 내보내기 사이에 유지되는지는 아직 검증하지 못했다(D7).
  - 아이디를 바꾼 계정은 언팔과 새 팔로워에 동시에 나온다. 짝짓지 않고 안내만 한다.
- **완료 기준**: Task 7의 `비교`, `언팔`, `새로 사라짐`, `원문 미포함` 테스트

### ST-02 저장소와 기록 파일
- **의존**: ST-01 · **PLAN**: Task 7(함수), Task 10(화면)
- **사용자 가치**: 2~4주 뒤 다시 받아 와야 비교가 된다. 그동안 기록이 남아 있어야 한다.
- **구현**
  - IndexedDB: DB `followNote`, store `snapshots`, 키 `[username, takenAt]`. `saveSnapshot`, `loadLatestSnapshot(username, before)`, `clearSnapshots`
  - 기록 파일: `snapshotToJson(s)` → `{ format: 'followNote-snapshot', version: 1, snapshot }`, `snapshotFromJson(text)`는 형식이 다르면 `InvalidSnapshotError`
  - 비교 기준 우선순위: 이전 ZIP → 기록 파일 → IndexedDB
- **엣지 케이스**: **아이폰 사파리는 7일 동안 사이트를 쓰지 않으면 IndexedDB를 지운다**(WebKit 추적 방지 정책). 기록 파일이 없으면 아이폰 사용자의 2~4주 뒤 비교가 깨진다.
- **완료 기준**: Task 7의 `기록 파일 왕복`, `잘못된 기록 파일` 테스트. Task 10에서 "기록 파일 저장 → 삭제 → ZIP과 기록 파일로 비교 → 변화 없음"을 확인한다

---

## 6. P0 — 화면 (UI)

배치는 PRODUCT.md 2장의 스케치를 따른다. 모바일 375px가 기준이고, 1024px 이상에서는 탭이 왼쪽 세로 메뉴로 바뀐다.

### UI-01 앱 틀
- **의존**: QA-02 · **PLAN**: Task 9
- **구현**: `mountShell(root)` → `{ show(tab), content }`
  - 탭 7개: `summary`, `follow`, `vanished`, `dm`, `security`, `compare`, `card`. 해시 라우팅(`#summary`)
  - 상단바: 제품명과 "다시 분석" 버튼. 하단 고정 문구 "Meta·Instagram과 무관한 독립 도구"
  - `estimateBadge()`: "추정" 배지. 누르면 판정 근거가 펼쳐진다
- **완료 기준**: 뒤로 가기로 이전 탭에 돌아간다. 키보드로 탭을 옮길 수 있다

### UI-02 시작 화면
- **의존**: UI-01, IN-03 · **PLAN**: Task 9
- **구현**: `mountStart(root, onFiles(current, previous?))`
  - 드롭존과 파일 선택(`multiple`, `.zip,.json`)
  - 접혀 있는 "이전 ZIP 또는 기록 파일로 비교" 입력
  - "다음 비교를 위해 기록 저장" 체크박스(기본 켜짐)
  - 문구 "데이터는 이 기기 밖으로 나가지 않습니다"
  - 내보내기 가이드: JSON 형식, 기간 "전체", DM을 원하면 "메시지" 선택, 링크는 4일 뒤 만료. 앱 화면 캡처는 쓰지 않는다
  - FAQ: 방문자 명단, 차단 확정, 남이 누른 좋아요 → 제공 불가
  - 분석 중에는 진행 막대, 오류가 나면 IN-04 문구와 IN-05 버튼
- **완료 기준**: Task 9 브라우저 확인

### UI-03 요약
- **의존**: UI-01, PA-07 · **PLAN**: Task 9
- **구현**: `renderSummary(el, d)`
  - 아이디, 전체 기간, 종류별 기간(PA-07), 팔로워·팔로잉 수
  - 인사이트(있을 때만): 최근 90일 프로필 방문 **수**와 언팔 **수**. "누가 방문했는지는 Instagram이 제공하지 않습니다"
  - 바로 가기: 맞팔 아님, 사라진 사람, 멀어진 사람, 드문 기기의 개수. 누르면 해당 탭으로 간다
- **완료 기준**: Task 9 브라우저 확인

### UI-04 맞팔
- **의존**: UI-01, ME-01 · **PLAN**: Task 9
- **구현**: `renderFollow(el, d)`
  - 세그먼트 3개(맞팔 아님 / 나만 받음 / 서로), 검색, 날짜 정렬
  - 항목마다 `https://www.instagram.com/<id>` 링크(`target="_blank"`, `rel="noopener noreferrer"`)
  - 언팔 관련 목록 위에 "비활성 계정이 섞일 수 있어요" **추정** 배지
  - 처음 50개만 그리고, 스크롤하면 더 그린다
- **완료 기준**: Task 9 브라우저 확인

### UI-05 사라진 사람
- **의존**: UI-01, ME-02 · **PLAN**: Task 9
- **구현**: `renderVanished(el, d)`. SPEC 문구와 **추정** 배지. 카드마다 받은편지함/요청, 나·상대 수, 처음·마지막 날짜, 접힌 미리보기 5줄
- **엣지 케이스**: `threads === null`이면 "DM 데이터 없음"과 "메시지"까지 포함해 다시 받는 법을 안내한다. 낱개 JSON으로 올렸으면 "ZIP으로 올려 주세요"
- **완료 기준**: J ZIP으로 14건이 보인다

### UI-06 DM 관계
- **의존**: UI-01, ME-03, ME-04 · **PLAN**: Task 10
- **구현**: `renderDm(el, d)`
  - 상대별 행: 총량, 나·상대, 먼저 말 건 비율, 답장 중앙값, 마지막 날짜. 펼치면 월별 막대(SVG)와 같은 내용의 텍스트 설명
  - "멀어진 사람" 섹션(**추정**), 단체방 섹션
  - 기준 문구는 `DM_DEFAULTS`에서 만든다. 예: "대화가 6시간 넘게 끊기면 새 대화로 봐요"
  - 375px에서는 행을 두 줄 카드로 바꾼다
- **완료 기준**: Task 10 브라우저 확인

### UI-07 보안
- **의존**: UI-01, ME-05 · **PLAN**: Task 10
- **구현**: `renderSecurity(el, d)`. 기기 그룹(드문 기기 강조), 로그인 시간표(요일×시간 히트맵, SVG), 비활성화·공개 전환·프로필 변경·계정 활동 목록. 데이터가 없으면 안내
- **완료 기준**: Task 10 브라우저 확인

### UI-08 비교
- **의존**: UI-01, ST-02 · **PLAN**: Task 10
- **구현**: `renderCompare(el, diff | null, note | null, onClear)`
  - 흐름(`main.ts`): 파싱 → 비교 기준 찾기(이전 ZIP → 기록 파일 → IndexedDB) → 아이디가 다르면 `diff = null`과 이유 → `compareSnapshots` → 저장이 켜져 있으면 `saveSnapshot`
  - 언팔 위에 "아이디를 바꾼 계정은 언팔과 새 팔로워에 동시에 보일 수 있어요"
  - `goneBoth`, `newlyVanished`에 **추정** 배지
  - 버튼: "기록 파일 저장", "저장된 기록 모두 삭제"
  - 기록이 없으면 "2~4주 뒤 다시 받아 오세요"와 "사파리는 7일 동안 안 쓴 사이트의 기록을 지울 수 있어요. 기록 파일을 저장해 두세요"
- **완료 기준**: Task 10 브라우저 확인 4가지

### UI-09 결과 카드
- **의존**: UI-01, ME-01, ME-03 · **PLAN**: Task 11
- **구현**: `drawCard(canvas, { mutualRate, totalMessages, topHour, showPartner? })`, 1080×1920
  - 숫자: 맞팔률(`mutual / following`), DM 총량, 가장 활발한 시간대(내 메시지 기준 시각의 최빈값)
  - 상대 이름은 체크박스를 켤 때만 넣는다. 켤 때 "다른 사람의 이름을 공개하기 전에 확인하세요"를 보여준다
  - 저장: `canvas.toBlob` → `navigator.canShare({ files })`면 `navigator.share`, 아니면 파일로 내려받기
  - 카드 하단에 서비스 주소를 작게 넣는다(공개 뒤. 그 전에는 비워 둔다)
- **완료 기준**: 크롬에서 PNG가 내려받아진다. 아이폰에서 공유 시트가 열린다(사용자 확인)

### UI-10 접근성과 반응형
- **의존**: UI-03~09 · **PLAN**: Task 9~11 확인 단계
- **구현**: 의미에 맞는 HTML 요소, 보이는 초점 표시, 명도 대비 4.5:1 이상, SVG에 텍스트 대체, 375px에서 가로 스크롤 없음
- **완료 기준**: 키보드만으로 모든 탭을 쓸 수 있다. 375px에서 모든 탭을 확인한다

---

## 7. P0 — 검증과 품질 (QA)

### QA-01 프로젝트 기반
- **의존**: 없음(첫 작업) · **PLAN**: Task 1
- **구현**: Vite + TypeScript strict(ES2022) + vitest. 스크립트 `dev`, `build`(`tsc && vite build`), `test`. `.gitignore`에 `node_modules`, `dist`, `*.zip`
- **시작 전 확인**: `git init`과 의존성 설치(`fflate`, `vite`, `typescript`, `vitest`)는 사용자 승인 후에 한다
- **완료 기준**: Task 1 Step 6

### QA-02 실데이터 검증과 기준값
- **의존**: ME-01~05, ST-01 · **PLAN**: Task 8
- **구현**: `tests/real.test.ts`. `REAL_EXPORT` 환경변수가 없으면 건너뛴다. `fs.openAsBlob`로 ZIP을 열어 모든 지표를 돌리고 **개수와 분포만** 출력한다
- **완료 기준**: J threads 75 / 메시지 6,222 / vanished 14, Y threads 43 / 메시지 10,153 / vanished 5. drifted, rare, initiatedByMe 분포가 상식적이다(예: 드문 기기가 절반을 넘지 않는다). 바꾼 기준값은 주석에 이유를 남긴다

### QA-03 문구 검사
- **의존**: UI-01 · **PLAN**: Task 9 Step 1-1
- **구현**: `tests/copy.test.ts`가 `src/ui/`와 `index.html`에서 금지어(`차단 확인`, `방문자 확인`, `몰래`, `인스타`, `innerHTML`)를 찾는다
- **완료 기준**: 금지어를 넣으면 테스트가 실패한다

### QA-04 최종 검증
- **의존**: UI-01~10, QA-03 · **PLAN**: Task 11 Step 2
- **완료 기준**
  - `npm test` 전부 통과, `npm run build` 성공
  - `npm run preview`로 J, Y를 분석했을 때 외부 도메인 요청 0건(Network 탭)
  - Y ZIP(155MB)을 데스크톱 크롬에서 10초 안에 분석
  - 375px에서 모든 탭
  - 아이폰 실기기 사파리: 사용자가 `npm run dev -- --host`로 직접 확인

---

## 8. P1 — 공개 준비 (PUB)

**시작 조건**: D1(겸업 확인)과 D2(수익 방향)가 정해져야 한다. 광고를 붙이지 않기로 해도 PUB-01~04는 필요하다.

### PUB-01 공개 사이트
- **의존**: QA-04, D3, D4
- **구현**: 같은 저장소에 정적 페이지를 둔다. Vite 멀티 페이지로 `site/`(공개 사이트)와 `app/`(분석 앱)을 따로 빌드한다.
  - 랜딩: 한 줄 소개("○○ for Instagram"), "데이터가 기기 밖으로 나가지 않음", 앱 열기 버튼, 결과 카드 예시, "Meta·Instagram과 무관"
  - 내보내기 가이드: 아이폰·안드로이드·PC별 단계. 앱 화면 캡처 대신 직접 그린 그림을 쓰고, Instagram 공식 도움말로 연결한다
  - 주제별 가이드 글: "언팔 확인 방법", "'Instagram 사용자'로 뜨는 이유", "차단 확인이 안 되는 이유" 등. 애드센스 신청에는 독창적인 글 10편 이상이 필요하다
  - FAQ
- **완료 기준**: QA-03 문구 검사를 `site/`에도 적용해 통과한다

### PUB-02 법률 문서
- **의존**: PUB-01, D2
- **구현**: 이용약관, 개인정보처리방침, 면책 문구. 항목은 PRODUCT.md 4.8 체크리스트를 그대로 쓴다. 광고를 붙이면 AdSense 필수 3항목을 처리방침에 넣는다
- **완료 기준**: 체크리스트 항목이 전부 들어가고, 모든 페이지 푸터에 링크가 있다

### PUB-03 배포와 origin 분리
- **의존**: PUB-01, D3
- **구현**
  - 공개 사이트는 `example.com`, 분석 앱은 `app.example.com`
  - 앱 응답 헤더: `Content-Security-Policy: default-src 'self'; connect-src 'none'; script-src 'self'; img-src 'self' blob: data:; style-src 'self'`
  - 프로필 링크(외부로 나가는 `<a>`)는 CSP의 영향을 받지 않는다
  - 정적 호스팅은 응답 헤더를 설정할 수 있는 곳이어야 한다(D3)
- **완료 기준**: 배포된 앱에서 분석 중 외부 요청 0건. CSP 위반 콘솔 오류 0건. 이 결과를 표시·광고법 실증 자료로 보관한다(PRODUCT 4.4)

### PUB-04 도메인과 검색 등록
- **의존**: PUB-03, D4
- **구현**: 도메인 구매(.com, 이름에 Instagram·인스타·Insta·gram 금지), Google Search Console과 네이버 서치어드바이저 등록, 사이트맵
- **완료 기준**: 두 검색 콘솔에서 사이트 소유가 확인된다

### PUB-05 광고
- **의존**: PUB-02, PUB-04, D2(광고를 붙이기로 한 경우만)
- **구현**: 애드센스 신청(ads.txt, 처리방침), 유럽 사용자용 내장 CMP 켜기, 광고는 랜딩과 가이드 글에만
- **완료 기준**: 앱 origin에는 광고 코드가 없다. 업로드·진행·결과 화면에 광고가 없다

### PUB-06 문의 창구와 후원
- **의존**: PUB-01, D2
- **구현**: 전용 문의 이메일(개인 이메일 사용 금지). 후원은 D2 결과에 따라 Buy Me a Coffee 링크
- **완료 기준**: 오류 안내의 "오류 정보 복사" 옆에 문의처가 보인다

### PUB-07 공개 사이트 측정
- **의존**: PUB-04, D5
- **구현**: Search Console 유입, 공개 사이트 방문 수. 분석 앱에는 측정 코드를 넣지 않는다
- **완료 기준**: 앱 origin 요청 0건이 유지된다

### PUB-08 홍보
- **의존**: PUB-04
- **구현**: "언팔 확인 방법" 쇼츠 영상(유튜브, 틱톡, 릴스), 가이드 글 SEO. TrackFollows도 처음 유입은 쇼츠였다
- **완료 기준**: 사람이 판단한다

---

## 9. P2 — 확장 (EX)

공개 뒤 D6에서 우선순위를 정한다. 파일 경로는 J 실데이터로 확인했다. 형식(키 구조)은 구현 전에 다시 확인한다.

| ID | 기능 | 데이터 | 구현 메모 | 추정 여부 |
|---|---|---|---|---|
| EX-01 | 관심도 순위: 내가 가장 관심 있는 사람 | DM, `likes/liked_posts.json`, `story_interactions/story_likes.json`, `comments/post_comments_N.json` | 항목별 가중 합. 가중치를 화면에 공개한다. 공유 카드 소재 | 추정 |
| EX-02 | 대화 시간대: 새벽에 자주 대화하는 상대 | DM 타임스탬프 | 상대별 시간대 분포. ME-03을 한 번 더 훑지 않도록 확장한다 | – |
| EX-03 | 내가 좋아요·댓글을 가장 많이 단 계정 | `liked_posts.json`, `story_likes.json`, `post_comments_N.json`, `reels_comments.json` | 계정별 집계 | – |
| EX-04 | 일방적인 관계 | DM | 내 메시지 비율과 답장 속도 차이 | 추정 |
| EX-05 | 관계 목록: 내가 차단·제한한 계정, 친한 친구, 스토리 숨김, 받은 팔로우 요청, 최근 언팔한 사람 | `connections/followers_and_following/blocked_profiles.json`, `restricted_profiles.json`, `close_friends.json`, `hide_story_from.json`, `recent_follow_requests.json`, `recently_unfollowed_profiles.json` | `recently_unfollowed_profiles.json`은 J는 객체, Y는 배열이다. 두 형식을 모두 받는다 | – |
| EX-06 | 사용 패턴(시간대·요일) | 모든 타임스탬프 | 히트맵 | – |
| EX-07 | 인사이트 상세: 팔로워 성별·연령·도시, 스토리별 도달 | `past_instagram_insights/audience_insights.json`, `stories.json`, `content_interactions.json` | 현지화 키 처리(PA-04와 같은 방식) | – |
| EX-08 | "Instagram이 보는 나": 광고 카테고리, 내 정보를 쓴 광고주, 메타 밖 활동 | `ads_information/instagram_ads_and_businesses/*.json`, `apps_and_websites_off_of_instagram/apps_and_websites/*.json` | 목록과 개수 | – |
| EX-09 | 검색 기록, 저장한 게시물, 스토리 투표 응답 | `logged_information/recent_searches/*.json`, `saved/saved_posts.json`, `story_interactions/polls.json` 등 | 목록 | – |
| EX-10 | HTML 내보내기 분석 | `.html` 파일 | `DOMParser`로 표를 읽는다. Instagram 기본 형식이 HTML이라 성공률에 직접 영향 | – |
| EX-11 | 압축 푼 폴더 통째로 올리기 | 폴더 경로 | 데스크톱 `webkitdirectory`, 드래그 `webkitGetAsEntry`. 경로가 살아 있어 DM까지 분석된다 | – |
| EX-12 | 내 아이디 변경 뒤 이어서 비교 | 스냅샷 | "같은 계정이에요" 확인 버튼으로 비교를 허용한다 | – |
| EX-13 | 공유 카드 이름 이니셜 처리 | – | 체크박스 옵션 | – |
| EX-14 | 홈 화면 추가(PWA)와 오프라인 동작 | – | 서비스 워커로 앱 파일을 캐시한다. 홈 화면 앱은 사파리와 저장소 수명이 따로 계산된다. "비행기 모드에서도 분석됨"은 신뢰 마케팅 소재다 | – |
| EX-15 | 두 계정 교차 분석 | 내보내기 2개 | 공통 팔로워, 겹치는 활동 | – |
| EX-16 | 유료 앱(구글플레이 인앱결제) | – | D2와 트래픽 확인 뒤 | – |

**만들지 않는 것**: 프로필 방문자 명단, 스토리 시청자 명단, 나를 차단한 사람 확정 명단, 남이 내 게시물에 누른 좋아요 명단(데이터에 없음). 사진 EXIF 위치 지도, 연락처 매칭(민감도가 높고 메모리 부담이 큼)

---

## 10. 결정 게이트 (D)

사람이 정해야 다음 기능이 풀린다. wayfinder의 결정 티켓 후보다.

| ID | 결정 | 막는 것 | 정하는 사람·방법 | 현재 |
|---|---|---|---|---|
| D1 | 회사 겸업 규정이 이 서비스를 허용하는가 | PUB 전체 | 사용자. PRODUCT 4.6의 질문 6개 | 미정 |
| D2 | 수익 방향: 사업자등록 후 광고 / 무수익 | PUB-02, 05, 06 | 사용자. 국세상담센터(126) 상담 뒤 | 미정. 추천 기본값은 무수익 |
| D3 | 정적 호스팅 선택(응답 헤더 설정, 서브도메인 지원) | PUB-01, 03 | 빌더 제안, 사용자 승인 | 미정 |
| D4 | 제품명과 도메인 확정, 상표 출원 여부 | PUB-01, 04 | 사용자. 변리사 검토 | 가칭 "팔로우노트". 42류 "팔로우(FOLLOW)"와 유사 여부 미확인 |
| D5 | 사용량 측정 방법 | PUB-07 | 사용자 | 추천: 공개 사이트에서만 측정 |
| D6 | P2 우선순위 | EX 전체 | 사용자 | 추천: EX-01, EX-02(공유 카드 소재), EX-10(성공률) |
| D7 | 대화 ID가 내보내기 사이에 유지되는가 | ST-01의 `newlyVanished` 정확도 | 2~4주 뒤 두 번째 내보내기로 확인 | 미검증 |
| D8 | 큰 내보내기가 여러 ZIP으로 나뉘는가 | IN-02의 문구 | 실제 사례 확인 | 미확인. 합치기는 미리 지원함 |

---

## 11. 위험과 검증 안 된 가정

| 가정 | 틀리면 | 대비 |
|---|---|---|
| 영어 인사이트 키(`Profile visits` 등) | 영어 내보내기에서 인사이트가 빈다 | 값이 없으면 칸을 숨긴다. 실데이터를 구하면 고친다 |
| 대화 ID 유지(D7) | `newlyVanished`가 틀린다 | 이전 ZIP을 함께 올리는 비교를 안내한다 |
| 아이폰 사파리가 155MB 스트림을 메모리 초과 없이 읽는다 | 아이폰에서 탭이 죽는다 | QA-04 실기기 확인. 안 되면 JSON 항목 크기 상한과 "PC에서 분석" 안내 |
| `fflate` 스트림 해제가 데스크톱에서 10초 안 | 성공 기준 미달 | 느리면 Web Worker로 옮긴다(의존성 추가 없음) |
| 브라우저 IndexedDB가 남아 있다 | 비교가 안 된다 | 기록 파일(ST-02) |
| "추정" 표기로 표시·광고법 위험이 충분히 낮아진다 | 공정위 실증 요구 | 판정 근거를 화면에 보이고, 금지어 검사(QA-03)를 유지한다 |
