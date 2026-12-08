import { defineConfig, type Plugin } from 'vitest/config'

// 앱이 보내는 네트워크 요청은 0건이어야 한다(CLAUDE.md). 브라우저가 이를 강제하게 한다.
// 개발 서버는 HMR 웹소켓이 필요해 빌드 결과에만 넣는다. frame-ancestors는 meta로 안 되므로 public/_headers에 둔다.
export const CSP = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' blob: data:",
  "connect-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
  "object-src 'none'",
].join('; ')

const csp = (): Plugin => ({
  name: 'follownote-csp',
  apply: 'build',
  transformIndexHtml: (html) => html.replace('<head>', `<head>\n    <meta http-equiv="Content-Security-Policy" content="${CSP}" />`),
})

export default defineConfig({
  plugins: [csp()],
  // modulepreload 폴리필은 fetch()로 모듈을 미리 받는다. 번들이 하나라 필요 없고, 요청 API가 번들에 남지 않게 끈다.
  build: { modulePreload: { polyfill: false } },
  test: { include: ['tests/**/*.test.ts'] },
})
