import { expect, test } from 'vitest'
import { parseExport } from '../src/parse/export'
import { readJsonEntries } from '../src/input/readZip'
import { asFile, makeExport, makeExportZip, PATHS } from './fixtures/build'

test('아이디·팔로워 수·팔로잉 수가 정확하다', () => {
  const d = parseExport(makeExport({ username: 'me.fixture', followers: [['f1', 'f2', 'f3']], following: ['g1', 'g2'] }))
  expect(d.me.username).toBe('me.fixture')
  expect(d.followers?.length).toBe(3)
  expect(d.following?.map((f) => f.username)).toEqual(['g1', 'g2'])
})

test('여러 파일로 나뉜 팔로워를 합쳐서 센다 (파일 번호 순서)', () => {
  const files = Array.from({ length: 11 }, (_, n) => [`u${n + 1}`])
  const d = parseExport(makeExport({ followers: files }))
  expect(d.followers?.map((f) => f.username)).toEqual(files.flat())
})

test('Threads 앱의 같은 이름 파일은 무시한다', () => {
  const d = parseExport(makeExport({ username: 'real.me', followers: [['a']], following: ['b'], threadsApp: true }))
  expect(d.me.username).toBe('real.me')
  expect(d.followers?.map((f) => f.username)).toEqual(['a'])
  expect(d.following?.map((f) => f.username)).toEqual(['b'])
})

test('경로가 없는 낱개 파일이어도 최상위 키가 다르면 무시한다', () => {
  const threads = makeExport({ threadsApp: true, omit: ['followers', 'following', 'personal'] })
  const loose = new Map([
    ['following.json', threads.get(PATHS.threadsFollowing)],
    ['personal_information.json', threads.get(PATHS.threadsPersonal)],
  ])
  const d = parseExport(loose)
  expect(d.following).toBeNull()
  expect(d.me.username).toBe('')
})

test('파일이 없으면 null, 비어 있으면 빈 배열', () => {
  const d = parseExport(makeExport({ omit: ['followers'], following: [] }))
  expect(d.followers).toBeNull()
  expect(d.following).toEqual([])
  expect(d.threads).toBeNull()
})

test('팔로우 시작 시각은 초 단위, exportedAt은 가장 늦은 시각(ms)', () => {
  const d = parseExport(makeExport({ followers: [['a', 'b']], following: ['c'] }))
  expect(d.followers?.[1].since).toBe(1_600_000_000 + 86_400)
  expect(d.exportedAt).toBe((1_600_000_000 + 2 * 86_400) * 1000)
})

test('ZIP 파일 → JSON 묶음 → 분석 결과: 깨진 한글 이름까지 복원된다', async () => {
  const zip = makeExportZip({ username: 'zip.me', name: '지어낸 사람', followers: [['a', 'b'], ['c']], following: ['d'], threadsApp: true })
  const { json } = await readJsonEntries(asFile(zip))
  const d = parseExport(json)
  expect(d.me).toEqual({ username: 'zip.me', name: '지어낸 사람' })
  expect([d.followers?.length, d.following?.length]).toEqual([3, 1])
})
