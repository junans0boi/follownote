import { expect, test } from 'vitest'

// 화면 문구 규칙(CLAUDE.md)을 사람이 아니라 테스트가 지킨다.
const FORBIDDEN = ['차단 확인', '방문자 확인', '몰래', '인스타', 'innerHTML']
// 런타임 네트워크 요청 0건: 요청을 만드는 API를 쓰지 않는다. (사용자가 누르는 링크는 요청이 아니다)
const NETWORK = ['fetch(', 'XMLHttpRequest', 'sendBeacon', 'WebSocket', 'EventSource', 'importScripts']

const sources: Record<string, string> = {
  ...import.meta.glob<string>('../src/**/*.{ts,css}', { query: '?raw', import: 'default', eager: true }),
  ...import.meta.glob<string>('../index.html', { query: '?raw', import: 'default', eager: true }),
}

function violations(files: Record<string, string>, words: string[]): string[] {
  return Object.entries(files).flatMap(([path, text]) => words.filter((w) => text.includes(w)).map((w) => `${path}: ${w}`))
}

test('검사 함수가 금지어를 실제로 잡는다', () => {
  expect(violations({ 'x.ts': 'el.innerHTML = "몰래 보기"' }, FORBIDDEN)).toEqual(['x.ts: 몰래', 'x.ts: innerHTML'])
})

test('소스를 실제로 읽고 있다', () => {
  expect(Object.keys(sources)).toContain('../src/main.ts')
  expect(Object.keys(sources)).toContain('../index.html')
  expect(Object.keys(sources).some((p) => p.endsWith('.css'))).toBe(true)
})

test('src와 index.html에 금지어가 없다', () => {
  expect(violations(sources, FORBIDDEN)).toEqual([])
})

test('네트워크 요청 API를 쓰지 않고, HTML·CSS에 외부 리소스 주소가 없다', () => {
  expect(violations(sources, NETWORK)).toEqual([])
  const markup = Object.fromEntries(Object.entries(sources).filter(([p]) => /\.(html|css)$/.test(p)))
  expect(violations(markup, ['http://', 'https://', '//fonts.', '@import'])).toEqual([])
})
