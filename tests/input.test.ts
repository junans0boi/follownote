import { expect, test } from 'vitest'
import { strToU8, zipSync } from 'fflate'
import { readInputs, readJsonEntries } from '../src/input/readZip'
import { mojibake } from './fixtures/build'

const FOLLOWING = 'connections/followers_and_following/following.json'
const MEDIA = 'media/posts/202401/clip.mp4'
const json = (v: unknown) => strToU8(JSON.stringify(v))
// 브라우저의 File.stream()처럼 64KB 조각으로 나오게 파트를 나눠 만든다.
const asFile = (zip: Uint8Array, name = 'export.zip') => {
  const parts: Uint8Array[] = []
  for (let i = 0; i < zip.length; i += 65536) parts.push(zip.slice(i, i + 65536))
  return new File(parts, name)
}
const noise =(n: number) => new Uint8Array(n).map((_, i) => (i * 2654435761) >>> 24)

test('JSON 항목만 풀고 문자열을 복원한다', async () => {
  const zip = zipSync({
    [FOLLOWING]: [json({ relationships_following: [{ title: mojibake('지어낸_이름') }] }), { level: 6 }],
    'personal_information/personal_information/personal_information.json': [json({ profile_user: [] }), { level: 0 }],
    [MEDIA]: [noise(60_000), { level: 0 }],
    'media/readme.txt': [json({ not: 'json entry' }), { level: 0 }],
  })
  const { names, json: entries } = await readJsonEntries(asFile(zip))
  expect(names).toHaveLength(4)
  expect([...entries.keys()].sort()).toEqual([
    FOLLOWING,
    'personal_information/personal_information/personal_information.json',
  ])
  expect(entries.get(FOLLOWING)).toEqual({ relationships_following: [{ title: '지어낸_이름' }] })
})

test('미디어 항목은 풀지 않는다: 풀 수 없는 압축 방식이어도 오류 없이 지나간다', async () => {
  // 첫 항목을 미디어로 두고 로컬 헤더의 압축 방식(오프셋 8)을 지원하지 않는 값으로 바꾼다.
  // 압축을 풀려고 하면 fflate가 오류를 낸다.
  const zip = zipSync({ [MEDIA]: [new Uint8Array(1000), { level: 0 }], [FOLLOWING]: json({ relationships_following: [] }) })
  zip[8] = 99
  const { names, json: entries } = await readJsonEntries(asFile(zip))
  expect(names).toEqual([MEDIA, FOLLOWING])
  expect(entries.get(FOLLOWING)).toEqual({ relationships_following: [] })
})

test('조각으로 읽으며 진행률을 알리고, 마지막에는 전체 바이트에 이른다', async () => {
  const zip = zipSync({ [MEDIA]: [noise(300_000), { level: 0 }], [FOLLOWING]: json({}) })
  const calls: [number, number][] = []
  await readJsonEntries(asFile(zip), (read, total) => calls.push([read, total]))
  expect(calls.length).toBeGreaterThan(1)
  expect(calls.at(-1)).toEqual([zip.length, zip.length])
})

test('readInputs는 ZIP 여러 개를 하나의 묶음으로 합치고 진행률은 전체 크기 기준이다', async () => {
  const a = zipSync({ [FOLLOWING]: json({ relationships_following: [] }) })
  const b = zipSync({ 'connections/followers_and_following/followers_1.json': json([]) })
  const calls: [number, number][] = []
  const out = await readInputs([new File([a], 'a.zip'), new File([b], 'b.zip')], (r, t) => calls.push([r, t]))
  expect(out.json.size).toBe(2)
  expect(calls.at(-1)).toEqual([a.length + b.length, a.length + b.length])
})
