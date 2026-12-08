# 큰 내보내기가 여러 ZIP으로 나뉘는가 (이슈 #11)

조사일: 2026-12-08

## 결론

1. Meta 공식 도움말(Instagram, Facebook)은 내보내기가 여러 ZIP으로 나뉜다는 말도, 나뉘지 않는다는 말도 하지 않는다. 1차 출처로는 **미확인**이다.
2. 2차 자료(사용자 블로그, 서비스 안내, 오픈소스 파서 문서)는 "큰 내보내기는 여러 ZIP으로 나뉜다"고 일관되게 적는다. Facebook 쪽 사용자 사례는 약 4GB를 넘자 2개(3.5GB, 2.7GB)로 나뉘었다고 한다. 기준 용량과 파일 이름 규칙은 확인되지 않았다.
3. 2차 자료에 따르면 각 ZIP은 같은 루트 구조(`your_instagram_activity/`, `media/` 등)를 나눠 담고, 프로필 파일은 한 ZIP에만 있으며, 미디어만 든 ZIP도 있다. 글의 JSON과 그 미디어가 다른 ZIP에 있을 수 있다. DM 대화 폴더 하나의 `message_N.json`이 두 ZIP에 걸치는지는 **미확인**이다.

## 근거

### 1차 출처 (Meta 공식)

- **Instagram Help Center, "Review and export a copy of your Instagram information"** (2026-12-08 열람, 영문)
  - 파일 크기는 선택한 정보 종류와 미디어 품질에 따라 커지거나 작아진다고만 적는다. 고화질 영상이면 커지고, 정보 한 종류만 고르면 작아진다는 예시가 있다.
  - 준비된 내보내기는 Export your information 도구의 Available downloads 섹션에서 4일 동안 받을 수 있다.
  - 분할, 여러 파일, part, 용량 한도에 관한 문장은 없다. 같은 페이지의 "What information can I export?", "Why you may not be able to export your information" 항목도 확인했으나 없다.
- **Instagram Help Center, "Information available to download from your Instagram profile"**: 정보 종류 설명뿐이고 파일 분할 언급은 없다.
- **Facebook Help Center, "내 Facebook 정보 사본 내보내기"** (2026-12-08 열람, 한국어·영문)
  - "ZIP 파일에는 요청한 모든 이미지와 동영상이 포함된 폴더가 들어 있습니다." ZIP을 단수로 쓴다.
  - 크기 설명과 4일 기한은 Instagram 문서와 같다. 분할 언급은 없다.
  - Accounts Center(Meta Account 설정)의 같은 내보내기 도구를 쓰므로 Instagram에도 같은 시스템이 적용된다고 볼 수 있다. 다만 이 문서도 분할을 말하지 않으므로 Instagram 적용 여부를 따로 판단할 근거가 되지 못한다.
- Facebook Help Center에서 "download your information multiple files"로 검색한 결과(상위 19건)에도 분할을 다루는 문서는 없었다.
- **Meta 공식 블로그, "Making It Easier To Manage Your Information Across Meta's Apps"** (2023-10-17): Facebook과 Instagram 정보를 한 번에 내려받을 수 있게 됐다는 내용뿐이고 분할, 용량 한도, 파일 이름 언급은 없다. 그 밖의 블로그 글에서도 분할 언급을 찾지 못했다.

### 2차 자료 (실제 사례·제3자 설명)

- **2차, Facebook 사용자 사례**: N=1 Lifestyle 블로그(2021-11-17). 약 4GB를 넘으면 Facebook이 여러 ZIP으로 나누기 시작한다고 적고, 본인 내보내기는 3.5GB와 2.7GB 두 개였다고 한다. 여러 ZIP은 한 폴더에 함께 풀라고 안내한다. 파일 이름은 적지 않았다. Instagram 사례가 아니고 5년 전 자료다.
- **2차, Facebook 변환 서비스**: FbZip2Blue 가이드(2026). 큰 내보내기는 여러 ZIP으로 나뉠 수 있으니 모두 보관하라고 한다. 기준과 이름은 없다.
- **2차, Instagram 안내**: Redact 블로그(2026-06 게시, 2026-10 수정). 큰 계정은 ZIP 여러 개로 올 수 있으니 한 폴더에 모두 풀라고 한다. Redact 뷰어 페이지는 "여러 ZIP이면 모두 넣으라", "여러 파일로 나뉜 대화도 하나로 읽는다"고 적는다.
- **2차, 이름 규칙 주장**: 1507 Systems 지원 문서(날짜 없음, 제3자 서비스). `part-1-of-3.zip`, `part-2-of-3.zip` 같은 이름으로 나뉜다고 적는다. 다른 자료에서 같은 이름을 찾지 못했고 출처도 밝히지 않아 신뢰도가 낮다.
- **2차, 오픈소스 파서 문서와 코드** (구조에 관한 주장, 근거 데이터는 공개되지 않음)
  - lifestream `packages/connect/social/meta/meta.md`: Meta는 큰 내보내기를 여러 ZIP으로 나누고 그중 하나만 프로필 파일을 가진다. 각 ZIP에서 같은 마커 경로로 루트를 찾는다(같은 루트 구조). 미디어만 든 조각이 있다. 글의 JSON과 미디어 파일이 다른 ZIP에 있을 수 있다. DM 첨부 파일이 다른 ZIP에 있을 수 있다.
  - lifestream `docs/user/connectors/instagram.md`: Instagram이 큰 내보내기를 여러 ZIP으로 나눌 수 있고, 프로필이 든 ZIP은 하나뿐이라고 사용자에게 안내한다.
  - ClouD-161803 `scripts/import-instagram-export.mjs`: 나뉜 내보내기에서는 `uri`가 가리키는 파일이 어느 조각에든 있을 수 있다고 주석에 적고, 모든 조각 루트에서 찾는다.
  - Yapalytics `js/instagram.js`: 나뉜 내보내기의 다른 조각에는 미디어만 있거나 프로필만 있을 수 있다고 주석에 적는다.

## 우리 앱에 주는 영향

- **안내 문구 제안**: "내보내기가 ZIP 여러 개로 왔다면 모두 한꺼번에 올려 주세요. 사진·영상만 든 ZIP이 섞여 있어도 괜찮습니다."
- **테스트 fixture에 반영할 점**
  - 나뉜 내보내기 fixture는 ZIP마다 같은 루트 구조(`connections/`, `your_instagram_activity/`, `media/` 등)를 쓰고 경로가 겹치지 않게 나눠 담는다.
  - `personal_information/personal_information.json`은 ZIP 하나에만 넣는다. 프로필 파일이 없는 ZIP이 섞여도 `MixedAccountsError`가 나지 않아야 한다.
  - JSON이 하나도 없는 미디어 전용 ZIP을 함께 올려도 "Instagram과 무관한 ZIP" 오류로 전체 분석을 막지 않고 건너뛰어야 한다. (현재 PLAN Task 2의 판별 규칙은 JSON 경로 기준이라 미디어 전용 ZIP을 무관한 파일로 볼 수 있다.)
  - 파일 이름은 근거가 없으므로 `part-N-of-M` 같은 이름 규칙에 기대는 로직이나 테스트를 만들지 않는다. ZIP 안의 경로로만 판별한다.
  - "몇 개 중 몇 개" 정보가 없으므로 빠진 ZIP을 확실히 알 수는 없다. 팔로워 파일 번호 공백(`followers_1`, `followers_3`) 같은 간접 신호만 쓸 수 있다.

## 미확인

- Instagram 내보내기가 실제로 여러 ZIP으로 나뉘는지(1차 출처 없음, Instagram 1차 사례도 없음).
- 나뉘는 기준 용량. 2차 자료의 "약 4GB"는 Facebook 사례이고 Instagram에 같은지 모른다.
- 파일 이름 규칙. `part-1-of-3.zip`은 출처 불명의 2차 주장 하나뿐이다. 우리 실데이터의 단일 ZIP 이름은 `instagram-<아이디>-<날짜>-<식별자>.zip` 형태다.
- DM 대화 폴더 하나(`message_1.json`, `message_2.json`)가 두 ZIP에 걸치는지.
- `followers_N.json`처럼 연결 정보 JSON이 여러 ZIP에 흩어지는지, 아니면 JSON은 한 ZIP에 모이고 미디어만 나뉘는지.
- Accounts Center 다운로드 화면(로그인 필요)에 여러 파일이 어떻게 표시되는지. 로그인 화면은 이번 조사에서 보지 않았다.
- 확인 방법: 사진·영상이 많은 계정으로 "사용 가능한 모든 정보", 높은 미디어 품질, 전체 기간을 골라 내보내기를 요청해 보는 것이 가장 확실하다.

## 출처

1차

- Instagram Help Center, Review and export a copy of your Instagram information: https://help.instagram.com/181231772500920/?locale=en_US
- Instagram Help Center, Information available to download from your Instagram profile: https://help.instagram.com/6947552812036899/?locale=en_US
- Facebook Help Center, 내 Facebook 정보 사본 내보내기 (Export a copy of your Facebook information): https://www.facebook.com/help/212802592074644
- Facebook Help Center, 내 정보 액세스 및 다운로드하기: https://www.facebook.com/help/1701730696756992/
- Meta Newsroom, Making It Easier To Manage Your Information Across Meta's Apps (2023-10-17): https://about.fb.com/news/2023/10/manage-your-information-across-apps/

2차

- N=1 Lifestyle, Getting Your Facebook Archive (2021-11-17): https://www.nequalsonelifestyle.com/2021/11/17/getting-your-facebook-archive/
- FbZip2Blue, How to download your Facebook export (2026): https://www.fbzip2blue.com/guides/download-facebook-export
- Redact, How to Download Your Instagram Data: https://redact.dev/blog/instagram-data-file-download
- Redact, Instagram Data Download Viewer: https://redact.dev/tools/instagram-data-viewer
- 1507 Systems, How to download your Instagram data export: https://1507systems.zohodesk.com/portal/en/kb/articles/how-to-download-your-instagram-data-export
- lifestream, meta.md: https://github.com/shlokkhemani/lifestream/blob/HEAD/packages/connect/social/meta/meta.md
- lifestream, instagram.md (사용자 문서): https://github.com/shlokkhemani/lifestream/blob/HEAD/docs/user/connectors/instagram.md
- ClouD-161803, import-instagram-export.mjs: https://github.com/ClouD-161803/ClouD-161803.github.io/blob/HEAD/scripts/import-instagram-export.mjs
- Yapalytics, instagram.js: https://github.com/mlapaglia/Yapalytics/blob/HEAD/js/instagram.js
