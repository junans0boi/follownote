<p align="center">
  <img src="docs/readme/banner.svg" alt="팔로우노트 for Instagram: 네트워크 요청 0건" width="100%">
</p>

<p align="center">
  <a href="README.md">English</a> · <b>한국어</b>
</p>

<p align="center">
  <img alt="network requests: 0" src="https://img.shields.io/badge/network_requests-0-1f9d55?style=flat-square">
  <img alt="servers: none" src="https://img.shields.io/badge/servers-none-101828?style=flat-square">
  <img alt="frameworks: also none" src="https://img.shields.io/badge/frameworks-also_none-cfe0ff?style=flat-square">
  <img alt="runtime deps: 1" src="https://img.shields.io/badge/runtime_deps-1-ffec8a?style=flat-square">
  <img alt="tests: 142 passing" src="https://img.shields.io/badge/tests-142_passing-c6eed8?style=flat-square">
</p>

---

```console
$ whoami
누가 언팔했는지 궁금한 사람

$ 아무_앱에_비밀번호_주기.sh
싫어요.

$ open follownote
> export.zip 올림
> 브라우저에서 155MB 읽는 중 .......... 끝
> 보낸 네트워크 요청: 0건
> 나를 맞팔 안 하는 사람: 57명   (비활성 계정이 섞였을 수 있음: 추정)
```

**팔로우노트**는 Instagram이 원래 내려받게 해 주는 공식 데이터 내보내기 파일을 읽고,
계산을 **전부 브라우저 탭 안에서** 끝냅니다. 로그인도, 비밀번호도, 서버도 없습니다.
"개인정보를 소중히 여깁니다" 배너 뒤에 추적기 열한 개가 붙어 있는 일도 없습니다.
ZIP이 들어가고 숫자가 나오며, 데이터는 기기 밖으로 한 바이트도 나가지 않습니다.

그리고 거짓말을 안 합니다. 내보내기 파일로 알 수 없는 건 "방문자 보기" 버튼을 파는 대신
**제공 불가**라고 말합니다. 짐작한 결과에는 **추정** 배지를 붙입니다.

> [!NOTE]
> Meta·Instagram과 무관하며, 제휴나 승인 관계가 없습니다.
> "Instagram"은 이 앱이 어떤 파일을 읽는지 설명하려고만 씁니다.

## 화면

<p align="center">
  <img src="docs/readme/start.jpg" width="260" alt="시작 화면: 내보내기 ZIP 고르기">
  &nbsp;
  <img src="docs/readme/summary.jpg" width="260" alt="요약: 맞팔 안 하는 사람 57명, 팔로워·팔로잉 칸">
  &nbsp;
  <img src="docs/readme/card.jpg" width="260" alt="숫자만 담은 공유용 결과 카드">
</p>

<p align="center"><sub>화면은 전부 지어낸 테스트 데이터입니다. <code>@sleepy.coder</code>는 실존 계정이 아닙니다 (아마도).</sub></p>

## 알 수 있는 것

정직함 표기: ✅ 내보내기에 그대로 있음 · 🔎 조합해서 짐작함, 그래서 **추정** · ❌ 데이터에 없음, 그래서 **제공 불가**

| 탭 | 보여 주는 것 | |
|---|---|---|
| **요약** | 나를 맞팔 안 하는 사람 수와 지난번 대비 변화. 팔로워·팔로잉·서로 팔로우 칸. 내보내기에 있으면 Instagram 공식 90일 수치(프로필 방문, 언팔). 종류별 데이터 기간도 보여 줘서 기간을 "전체" 대신 "최근 1년"으로 고른 걸 알 수 있습니다 (다들 그럽니다). | ✅ |
| **맞팔** | 맞팔 아님, 나만 받음(상대만 나를 팔로우), 서로 팔로우. 검색과 정렬. | ✅ 🔎 |
| **사라진 사람** | 1:1 DM 상대 이름이 "Instagram 사용자"로 바뀐 경우. 나를 차단했는지, 계정을 삭제·비활성화했는지는 데이터로 구분이 안 됩니다. | 🔎 |
| **DM 관계** | 가장 많이 대화한 상대, 월별 그래프, 멀어진 사람(메시지 50개 이상 주고받다가 90일 넘게 조용함). 단체방과 나와의 채팅은 뺍니다. | ✅ 🔎 |
| **보안** | 로그인·로그아웃 기록을 기기별로 묶기, 하루만 나타난 드문 기기, 시간대 표, 계정 변경 이력. IP로 위치는 찾지 않습니다 (그러려면 네트워크 요청이 필요하니까요). | ✅ 🔎 |
| **비교** | 예전 내보내기나 저장해 둔 기록 파일을 함께 올리면 새 팔로워, 언팔, 양쪽 목록에서 사라진 사람, 새로 사라진 대화를 보여 줍니다. | ✅ 🔎 |
| **결과 카드** | 숫자만 담은 1080×1920 PNG(맞팔률, DM 총량, 가장 활발한 시간대). 체크하지 않으면 다른 사람 아이디는 안 들어가고, 체크하면 한 번 더 경고합니다. | ✅ |

### 알 수 없는 것 (다른 누구도 모릅니다)

| 질문 | 답 |
|---|---|
| 내 프로필 방문자는? | ❌ 내보내기에 없습니다. 된다고 하는 앱은 짐작하거나 사기입니다. |
| 나를 차단한 사람을 확정할 수 있나? | ❌ 데이터에서 차단과 탈퇴가 똑같이 보입니다. 그래서 **추정**입니다. |
| 다른 사람 게시물에 누가 좋아요를 눌렀나? | ❌ 내 내보내기에는 내 활동만 있습니다. |

## 동작 방식

<p align="center">
  <img src="docs/readme/flow.svg" alt="export.zip이 브라우저 탭으로 들어가 JSON만 풀기, 파싱, 계산, 화면 순으로 처리됨. 인터넷으로 가는 화살표는 막혀 있음." width="100%">
</p>

- **스트림으로 압축 풀기**: [`fflate`](https://github.com/101arrowz/fflate)로 `.json` 항목만 풉니다. 사진과 영상 150MB는 메모리에 올리지 않고 건너뜁니다.
- **한글 깨짐 복구**: Instagram 내보내기는 UTF-8 글자를 Latin-1처럼 저장해서 `í\u0095\u009c`가 `한`이 돼야 합니다. 모든 문자열을 복원합니다.
- **입력 판별**: 전체 내보내기, 팔로우만 고른 내보내기, ZIP 여러 개, 압축 푼 JSON 파일 모두 받습니다. HTML 내보내기, 페이스북 파일, 손상된 ZIP, 두 계정이 섞인 파일에는 스택 트레이스 대신 "이렇게 다시 받으세요"를 보여 줍니다.
- **스냅샷**은 IndexedDB에 둡니다. 팔로워·팔로잉 아이디와 날짜뿐입니다. 사파리는 7일 동안 안 들어간 사이트의 저장소를 지우므로, 작은 JSON 기록 파일로도 저장할 수 있습니다.
- **CSP**를 빌드된 HTML에 넣었습니다: `default-src 'none'; connect-src 'none'`. 실수로 요청 코드를 써도 브라우저가 막습니다.
- **빌드를 grep하는 테스트**: `dist/`에 `fetch`, `XMLHttpRequest`, `WebSocket`, `sendBeacon`, 외부 주소가 끼어들면 `npm run check:dist`가 실패합니다.

## 내보내기 파일 받는 법

1. Instagram 앱 → 계정 센터 → **내 정보 다운로드**
2. 형식은 **JSON**(HTML 아님), 기간은 **전체**
3. **팔로워 및 팔로잉**을 고릅니다. DM 탭까지 보려면 **메시지**도 고릅니다.
4. 알림이 오면 받습니다. 다운로드 링크는 **4일 뒤 만료**되니 그 안에 받으세요.

## 폴더 구조

```text
src/
├── input/     # 방금 올린 게 뭔지 판별: ZIP / JSON / 엉뚱한 파일. 스트림 압축 풀기
├── parse/     # 내보내기 JSON → 평범한 객체, 한글 깨짐 복원
├── metrics/   # 맞팔, DM, 사라진 사람, 보안, 비교, 카드: 순수 함수
├── store/     # IndexedDB 스냅샷
└── ui/        # 바닐라 DOM, CSS 파일 하나, 프레임워크 0개
tests/
└── fixtures/  # 실데이터 키 구조만 본뜬 가짜 내보내기 ZIP 생성기
```

React도, 상태 관리 라이브러리도, 차트 라이브러리도 없습니다. 차트는 SVG와 CSS로 그립니다.
런타임 의존성은 `fflate` 하나뿐입니다. inflate를 직접 구현하는 건 재미가 죽으러 가는 곳이라서요.

## FAQ

**DM 내용이 어딘가로 올라가나요?**
아니요. 기기에 저장하지도 않습니다. 메시지 수만 세고, 탭을 닫으면 본문은 사라집니다.

**왜 이렇게 "추정"이 많나요?**
내보내기로는 정말 구분이 안 되는 경우가 있어서입니다. 자신만만한 거짓말보다 노란 배지가 낫습니다.

**왜 바닐라 TypeScript인가요?**
탭 여섯 개에 프레임워크는 필요 없습니다. 앱 전체 JS가 gzip 전 80KB 정도입니다.

**배포했나요?**
아직입니다. 지금은 로컬 전용입니다. 배포할 때는 분석 앱을 별도 origin에 두고 위의 CSP를 겁니다.

## 라이선스

아직 라이선스 파일이 없어서, 지금은 모든 권리를 보유합니다.
