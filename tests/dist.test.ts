// M5 빌드 결과 검사. 앱이 보내는 네트워크 요청 0건(CLAUDE.md)을 번들에서도 확인한다.
// 검사 함수 테스트는 늘 돌고, dist 검사는 `npm run check:dist`(CHECK_DIST=1)로 빌드 뒤에만 돈다.
import { expect, test } from 'vitest'
import config from '../vite.config'

// 요청을 만드는 API와 외부 주소. 프로필 링크 기준 주소와 SVG 이름공간(요청 아님)만 허용한다.
const BANNED = ['fetch(', 'XMLHttpRequest', 'sendBeacon', 'WebSocket', 'http://', 'https://']
const ALLOWED = ['https://www.instagram.com/', 'http://www.w3.org/2000/svg']

export function distViolations(files: Record<string, string>): string[] {
  return Object.entries(files).flatMap(([path, text]) => {
    const rest = ALLOWED.reduce((t, a) => t.split(a).join(''), text)
    return BANNED.filter((w) => rest.includes(w)).map((w) => `${path}: ${w}`)
  })
}

test('M5 검사 함수: 요청 API와 외부 주소를 잡고, 프로필 기준 주소와 SVG 이름공간은 허용한다', () => {
  expect(distViolations({ 'a.js': 'fetch(u);new WebSocket(x);"https://cdn.example/x"' })).toEqual(['a.js: fetch(', 'a.js: WebSocket', 'a.js: https://'])
  expect(distViolations({ 'b.js': '`https://www.instagram.com/${u}/`;createElementNS("http://www.w3.org/2000/svg","svg")' })).toEqual([])
})

test('M5 modulepreload 폴리필(fetch를 쓴다)을 넣지 않는다', () => {
  const build = (config as { build?: { modulePreload?: { polyfill?: boolean } } }).build
  expect(build?.modulePreload?.polyfill).toBe(false)
})

const env = import.meta.env as Record<string, string | undefined>
test.skipIf(!env.CHECK_DIST)('M5 dist 번들에 요청 API와 외부 주소가 없다', async () => {
  const fs = (await import('node:fs' as string)) as { readdirSync(p: string, o: { recursive: true }): string[]; readFileSync(p: string, e: 'utf8'): string; statSync(p: string): { isFile(): boolean } }
  const files: Record<string, string> = {}
  for (const p of fs.readdirSync('dist', { recursive: true }))
    if (/\.(js|html|css)$/.test(p) && fs.statSync(`dist/${p}`).isFile()) files[p] = fs.readFileSync(`dist/${p}`, 'utf8')
  expect(Object.keys(files).some((p) => p.endsWith('.js'))).toBe(true)
  expect(distViolations(files)).toEqual([])
})
