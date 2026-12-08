# 정적 호스팅 비교 (이슈 #6)

조사일: 2026-12-08. 근거는 각 호스팅의 공식 문서, 요금제 페이지, 약관이다. 번호 `[S#]`는 맨 아래 출처를 가리킨다.

## 결론

**추천: Cloudflare Pages** (공개 사이트 프로젝트 1개 + 분석 앱 프로젝트 1개)

1. 정적 파일 요청은 무료 플랜에서도 무제한이다 [S3]. 하루 수천 명이 와도 대역폭 한도에 걸려 사이트가 멈출 위험이 없다. Netlify(월 약 15GB 상당)와 Vercel·GitHub Pages(월 100GB)는 한도가 있다.
2. 광고를 붙여도 플랜 조건에 걸리지 않는다. Vercel Hobby는 약관상 비상업 용도만 허용하고, 공식 가이드가 애드센스 포함을 상업적 이용의 예로 든다 [S6][S7]. GitHub Pages도 사업용 무료 호스팅을 금지한다 [S13].
3. `_headers` 파일로 앱 origin에 CSP를 걸 수 있다 [S1]. 루트 도메인과 `app.` 서브도메인을 프로젝트별로 연결할 수 있고, 서울에 데이터센터가 있다 [S2][S5].

조건: 루트 도메인을 연결하려면 도메인의 네임서버를 Cloudflare로 옮겨야 한다 [S2]. 접속 로그 보관 기간은 공식 문서에서 찾지 못했다(아래 "미확인").

## 비교표

| 조건 | Cloudflare Pages | Vercel (Hobby) | Netlify (Free) | GitHub Pages |
|---|---|---|---|---|
| 응답 헤더(CSP) 설정 | ✅ `_headers` 파일. 규칙 100개, 한 줄 2,000자 [S1] | ✅ `vercel.json`의 `headers`. 정적 파일에도 적용 [S8] | ✅ `_headers` 또는 `netlify.toml` [S10] | ❌ 공식 문서에 헤더 설정 기능이 없다(미확인: 명시적 "불가" 문구는 못 찾음). `<meta>` CSP로 `connect-src`는 대신할 수 있다 [S17] |
| 루트 + `app.` 각각 연결 | ✅ 프로젝트당 도메인 100개. 루트는 Cloudflare 네임서버 필수, 서브도메인은 외부 DNS CNAME 가능 [S2][S4] | ✅ 루트는 A 레코드, 서브도메인은 CNAME. 프로젝트당 50개 [S9] | ✅ 루트는 ALIAS/A, 서브도메인은 CNAME [S12] | ⚠️ 저장소 2개로 나누면 가능. 저장소마다 사이트 1개 [S14][S15] |
| 무료로 하루 수천 명 | ✅ 정적 요청 무료·무제한 [S3] | ⚠️ 월 100GB 전송, CDN 요청 100만 건. 넘으면 일시정지 [S7] | ❌ 월 300크레딧(대역폭만 쓰면 약 15GB). 다 쓰면 모든 사이트 일시정지 [S11][S16] | ⚠️ 월 100GB 소프트 한도 [S13] |
| 광고(애드센스) 붙일 때 | ✅ 금지 조항 못 찾음(약관 전문 검토는 미확인) | ❌ Hobby는 비상업 전용, 애드센스는 상업적 이용 [S6][S18] | ⚠️ 무료 플랜 상업 이용 조항 미확인 | ⚠️ "온라인 사업용 무료 호스팅" 금지 [S13] |
| 개인 가입 | 미확인(공식 문서에서 개인 가입 조건을 따로 찾지 않음) | ✅ Hobby는 개인용 [S6] | ✅ Free 플랜 대상 "Individual" [S11] | ✅ 개인 무료 계정, 공개 저장소 [S15] |
| 접속 로그 | Cloudflare는 Customer Logs의 처리자. 보관 기간 명시 없음 [S19] | 방문자 IP 수집 명시. 보관 기간 명시 없음. Hobby 런타임 로그 1시간 [S6][S20] | 보관 기간 명시 없음 [S21] | 방문자 IP를 보안 목적으로 기록·저장. 기간 명시 없음 [S14][S22] |
| 한국 속도 | 서울 데이터센터 있음 [S5]. 무료 플랜 트래픽이 서울로 가는지는 미확인 | 서울 리전 `icn1` 있음 [S23] | 미확인 | 미확인 |

## 후보별 메모

### Cloudflare Pages
- 헤더: `_headers` 파일을 빌드 결과 폴더에 넣는다. 정적 파일 응답에 적용되고, Pages Functions 응답에는 적용되지 않는다 [S1]. 앱은 Functions를 쓰지 않으므로 문제없다.
- PUB-03의 CSP 한 줄(`default-src 'self'; connect-src 'none'; ...`)은 2,000자 한도 안이다 [S1].
- 도메인: 루트 도메인은 "Cloudflare zone으로 추가하고 네임서버를 설정"해야 하고, 같은 계정의 zone이어야 한다. 서브도메인은 zone이 아니어도 CNAME으로 된다 [S2]. 도메인을 살 때 DNS를 Cloudflare에 두는 것으로 정하면 된다.
- 한도: 월 빌드 500회, 사이트당 파일 2만 개, 파일당 25MiB [S4]. 정적 요청은 무료·무제한 [S3].
- Workers 정적 자산으로 옮겨도 `_headers`가 그대로 지원된다 [S24]. 나중에 Pages에서 Workers로 옮길 일이 생겨도 설정을 다시 짤 필요가 없다.
- 로그: 개인정보처리방침상 Cloudflare는 최종 사용자의 IP 등 트래픽 정보를 처리하고, 대시보드로 주는 "Customer Logs"에 대해서는 처리자다. 보관 기간은 "사업 목적에 맞는 기간"이라고만 적혀 있다 [S19].

### Vercel (Hobby)
- 헤더: `vercel.json`의 `headers`로 정적 파일과 함수 모두에 설정한다 [S8].
- 상업적 이용: 약관 4조는 "Hobby 플랜은 개인적 또는 비상업적 용도로만" 쓰라고 한다 [S6]. 2026-01-01 시점의 공식 Fair Use 가이드는 상업적 이용의 예로 "Google AdSense 같은 광고 포함"을 든다 [S18]. 현재 가이드 페이지(2026-11-12 갱신)의 본문 텍스트에서는 이 절을 확인하지 못했다 [S7]. 약관 조항은 그대로이므로 **광고를 붙이면 Pro(유료)가 필요하다**고 보는 게 안전하다.
- 한도: 월 Fast Data Transfer 100GB, CDN 요청 100만 건. 넘으면 팀이 일시정지되고 30일을 기다려야 하며 자동으로 풀리지 않는다 [S7][S6].
- 로그: Hobby 런타임 로그 1시간 보관 [S6]. 처리방침은 고객 사이트 방문자 IP를 수집한다고 적고, 보관 기간은 "필요한 최소 기간"이라고만 한다 [S20].
- 광고를 안 붙이는 앱 origin만 Vercel에 두는 방법도 있지만, 약관은 프로젝트가 아니라 "누군가의 금전적 이득"을 기준으로 보므로 [S18] 같은 제품의 일부인 앱도 걸릴 수 있다.

### Netlify (Free)
- 헤더: `_headers` 또는 `netlify.toml`. Netlify가 직접 서빙하는 파일에만 적용된다 [S10].
- 한도가 가장 빡빡하다. 월 300크레딧, 웹 요청 1만 건당 2크레딧, 대역폭 1GB당 20크레딧 [S16]. 대역폭만 쓰면 약 15GB다. 하루 5,000명이 방문당 0.1MB만 받아도 월 15GB에 닿는다.
- 크레딧을 다 쓰면 팀의 **모든 사이트가 "Site not available"로 멈추고**, 무료 플랜은 추가 구매도 안 된다. 다음 주기까지 기다려야 한다 [S11].
- 무료 플랜의 상업 이용 조항: 요금제 페이지에는 언급이 없다 [S25]. 미확인.

### GitHub Pages
- 헤더: 공식 문서에 커스텀 응답 헤더 설정 방법이 없다. 사용 한도 문서에도 헤더 언급이 없다 [S13]. 다만 CSP는 HTML `<meta http-equiv>`로도 걸 수 있고, meta에서 안 되는 지시어는 `report-uri`, `frame-ancestors`, `sandbox`뿐이다 [S17]. 앱 CSP의 핵심인 `connect-src 'none'`은 meta로 가능하다.
- 도메인: 저장소마다 사이트 1개이고 커스텀 도메인을 저장소별로 지정한다 [S14][S15]. 루트와 `app.`을 쓰려면 저장소를 2개로 나눠야 한다.
- 금지 용도: "온라인 사업을 운영하는 무료 웹 호스팅"이나 상업 거래·상업 SaaS가 주목적인 사이트는 안 된다 [S13]. 광고가 붙은 무료 도구 사이트가 여기에 해당하는지는 미확인.
- 로그: 방문자 IP를 "보안 목적으로 기록·저장"한다. 로그인 여부와 무관하다 [S14]. 보관 기간은 처리방침에 명시가 없다 [S22].
- 무료 계정은 공개 저장소에서만 Pages를 쓸 수 있다 [S15]. 코드를 공개해도 되는지 먼저 정해야 한다.

## 미확인

- **접속 로그 보관 기간**: 네 곳 모두 처리방침에 구체적 기간이 없다 [S19][S20][S21][S22]. 처리방침에는 "호스팅 업체가 보안·운영 목적으로 접속 IP 등을 처리하며 보관 기간은 업체 방침에 따른다"고 적고 각 업체 처리방침 링크를 다는 방식이 현실적이다. 정확한 기간이 필요하면 각 업체에 문의해야 한다.
- **무료 사용자가 원시 접속 로그를 받을 수 있는지**: Cloudflare Logs 문서에 플랜별 제공 여부가 없다 [S26]. Netlify·GitHub Pages도 확인하지 못했다.
- **한국 실측 속도**: Cloudflare 서울 데이터센터 [S5], Vercel 서울 리전 [S23]은 확인했다. 그러나 Cloudflare 무료 플랜의 한국 트래픽이 서울에서 처리되는지, Netlify·GitHub Pages의 한국 거점은 공식 문서로 확인하지 못했다. 배포 후 국내 통신 3사 회선에서 실측해야 한다.
- **Cloudflare 약관의 광고·상업 이용 조항**: 요금·한도 문서에는 제한이 없었으나 약관 전문은 검토하지 않았다.
- **Netlify 무료 플랜의 상업 이용 허용 여부**.
- **Cloudflare 개인 가입 조건**: 공식 문서에서 따로 확인하지 않았다.
- **GitHub Pages에서 커스텀 헤더가 "불가"라는 명시 문구**: 기능 설명이 없다는 것만 확인했다.
- **방문당 전송량**: 앱 번들 크기가 아직 없어서 월 전송량을 계산하지 못했다. Vercel·GitHub Pages 100GB 한도의 여유는 번들 크기에 달려 있다.

## 출처

- [S1] Cloudflare Pages, Headers: https://developers.cloudflare.com/pages/configuration/headers/
- [S2] Cloudflare Pages, Custom domains: https://developers.cloudflare.com/pages/configuration/custom-domains/
- [S3] Cloudflare Pages Functions, Pricing: https://developers.cloudflare.com/pages/functions/pricing/
- [S4] Cloudflare Pages, Limits: https://developers.cloudflare.com/pages/platform/limits/
- [S5] Cloudflare, Global network: https://www.cloudflare.com/network/
- [S6] Vercel, Hobby plan: https://vercel.com/docs/plans/hobby / Vercel Terms of Service §4: https://vercel.com/legal/terms
- [S7] Vercel, Fair Use Guidelines(현재판): https://vercel.com/docs/limits/fair-use-guidelines
- [S8] Vercel, vercel.json headers: https://vercel.com/docs/project-configuration/vercel-json#headers
- [S9] Vercel, Adding & Configuring a Custom Domain: https://vercel.com/docs/domains/working-with-domains/add-a-domain
- [S10] Netlify, Custom headers: https://docs.netlify.com/manage/routing/headers/
- [S11] Netlify, Billing FAQ for credit-based plans: https://docs.netlify.com/manage/accounts-and-billing/billing/billing-for-credit-based-plans/billing-faq-for-credit-based-plans/
- [S12] Netlify, Configure external DNS: https://docs.netlify.com/manage/domains/configure-domains/configure-external-dns/
- [S13] GitHub Docs, GitHub Pages limits: https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits
- [S14] GitHub Docs, About GitHub Pages(Data collection, 사이트 수): https://docs.github.com/en/pages/getting-started-with-github-pages/about-github-pages
- [S15] GitHub Docs, About custom domains / GitHub's plans: https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/about-custom-domains-and-github-pages , https://docs.github.com/en/get-started/learning-about-github/githubs-plans
- [S16] Netlify, Credit-based pricing plans: https://docs.netlify.com/manage/accounts-and-billing/billing/billing-for-credit-based-plans/credit-based-pricing-plans/
- [S17] W3C, Content Security Policy Level 3 §3.3 The meta element: https://www.w3.org/TR/CSP3/#meta-element
- [S18] Vercel, Fair Use Guidelines "Commercial usage"(2026-01-01 보관본): https://web.archive.org/web/20260101094855/https://vercel.com/docs/limits/fair-use-guidelines
- [S19] Cloudflare, Privacy Policy(§1, §2, §6, §11): https://www.cloudflare.com/privacypolicy/
- [S20] Vercel, Privacy Notice: https://vercel.com/legal/privacy-policy
- [S21] Netlify, Privacy Statement: https://www.netlify.com/privacy/
- [S22] GitHub General Privacy Statement: https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement
- [S23] Vercel, Global network and regions: https://vercel.com/docs/regions
- [S24] Cloudflare Workers, Migrate from Pages: https://developers.cloudflare.com/workers/static-assets/migration-guides/migrate-from-pages/
- [S25] Netlify, Pricing: https://www.netlify.com/pricing/
- [S26] Cloudflare, Logs: https://developers.cloudflare.com/logs/
