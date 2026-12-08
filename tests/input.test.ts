import { expect, test } from 'vitest'
import { strToU8, zipSync } from 'fflate'
import { CorruptZipError, MixedAccountsError, readInputs, readJsonEntries, readLooseFiles } from '../src/input/readZip'
import { classifyInput, diagnostics } from '../src/input/classify'
import { parseExport } from '../src/parse/export'
import { asFile, makeExport, makeExportZip, mojibake, PATHS } from './fixtures/build'

const FOLLOWING = 'connections/followers_and_following/following.json'
const MEDIA = 'media/posts/202401/clip.mp4'
const json = (v: unknown) => strToU8(JSON.stringify(v))
const noise = (n: number) => new Uint8Array(n).map((_, i) => (i * 2654435761) >>> 24)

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
  const out = await readInputs([asFile(a, 'a.zip'), asFile(b, 'b.zip')], (r, t) => calls.push([r, t]))
  expect(out.json.size).toBe(2)
  expect(calls.at(-1)).toEqual([a.length + b.length, a.length + b.length])
})

// ---- #14 입력 견고성: 판별·합치기·오류 ----

const kindOf = async (...zips: Record<string, Uint8Array>[]) =>
  classifyInput((await readInputs(zips.map((z, i) => asFile(zipSync(z), `p${i}.zip`)))).names)

test('손상된 ZIP: 뒤쪽 절반이 잘리면 CorruptZipError', async () => {
  const zip = makeExportZip()
  await expect(readInputs([asFile(zip.slice(0, zip.length >> 1))])).rejects.toBeInstanceOf(CorruptZipError)
})

test('손상된 ZIP: ZIP이 아닌 바이트와 항목이 없는 ZIP도 CorruptZipError', async () => {
  await expect(readInputs([asFile(noise(5000), 'x.zip')])).rejects.toBeInstanceOf(CorruptZipError)
  await expect(readInputs([asFile(zipSync({}), 'empty.zip')])).rejects.toBeInstanceOf(CorruptZipError)
})

test('낱개 JSON은 파일 이름을 키로 읽고 문자열을 복원한다', async () => {
  const out = await readLooseFiles([new File([JSON.stringify({ a: mojibake('지어낸') })], 'following.json')])
  expect(out.json.get('following.json')).toEqual({ a: '지어낸' })
  expect(out.names).toEqual(['following.json'])
})

test('ZIP을 풀어 받은 낱개 JSON 여러 개를 이름으로 판별해 분석한다', async () => {
  const files = [...makeExport({ username: 'loose.me', followers: [['f.a'], ['f.b']], following: ['g.a'] })].map(
    ([path, v]) => new File([JSON.stringify(v)], path.slice(path.lastIndexOf('/') + 1)),
  )
  const { names, json } = await readInputs(files)
  expect(classifyInput(names)).toBe('instagram-json')
  const d = parseExport(json)
  expect(d.me.username).toBe('loose.me')
  expect(d.followers?.map((f) => f.username)).toEqual(['f.a', 'f.b'])
  expect(d.following?.map((f) => f.username)).toEqual(['g.a'])
})

test('낱개 대화 파일은 경로가 없어 읽지 않고, 그것만 있으면 loose-dm으로 판별한다', async () => {
  const out = await readInputs([new File(['{"messages":[]}'], 'message_1.json')])
  expect(out.json.size).toBe(0)
  expect(classifyInput(out.names)).toBe('loose-dm')
})

test('ZIP 여러 개는 합친 파일 목록으로 판별하고 하나로 합친다', async () => {
  // 앞 ZIP에는 미디어만, 뒤 ZIP에 JSON이 있어도 합치면 Instagram 내보내기다.
  const media = zipSync({ 'media/posts/202001/a.jpg': new Uint8Array(100) })
  const rest = makeExportZip({ username: 'same.me', following: ['g.a', 'g.b'] })
  const { names, json } = await readInputs([asFile(media, 'part1.zip'), asFile(rest, 'part2.zip')])
  expect(classifyInput(names)).toBe('instagram-json')
  expect(parseExport(json).following).toHaveLength(2)
})

test('같은 계정의 ZIP 두 개는 합쳐서 분석한다', async () => {
  const a = makeExportZip({ username: 'same.me', omit: ['followers'] })
  const b = makeExportZip({ username: 'same.me', omit: ['following'] })
  const d = parseExport((await readInputs([asFile(a, 'a.zip'), asFile(b, 'b.zip')])).json)
  expect(d.followers).not.toBeNull()
  expect(d.following).not.toBeNull()
})

test('다른 계정의 내 정보 파일이 섞이면 MixedAccountsError (ZIP끼리, ZIP과 낱개 JSON)', async () => {
  const a = asFile(makeExportZip({ username: 'one.me' }), 'a.zip')
  const b = asFile(makeExportZip({ username: 'two.me' }), 'b.zip')
  await expect(readInputs([a, b])).rejects.toBeInstanceOf(MixedAccountsError)
  const loose = new File([JSON.stringify(makeExport({ username: 'two.me' }).get(PATHS.personal))], 'personal_information.json')
  await expect(readInputs([a, loose])).rejects.toBeInstanceOf(MixedAccountsError)
})

test('Threads 앱의 내 정보 파일은 다른 계정으로 보지 않는다', async () => {
  await expect(readInputs([asFile(makeExportZip({ username: 'one.me', threadsApp: true }))])).resolves.toBeDefined()
})

test('JSON 없이 미디어만 든 ZIP 하나는 instagram-media (무관한 ZIP이 아니다)', async () => {
  expect(await kindOf({ 'media/posts/202001/a.jpg': new Uint8Array(10), 'media/reels/202002/b.mp4': new Uint8Array(10) })).toBe('instagram-media')
  expect(await kindOf({ 'your_instagram_activity/messages/inbox/x_1/photos/1.jpg': new Uint8Array(10) })).toBe('instagram-media')
})

test('HTML 형식 내보내기는 instagram-html', async () => {
  expect(await kindOf({ 'connections/followers_and_following/followers_1.html': strToU8('<html>'), 'media/a.jpg': new Uint8Array(1) })).toBe('instagram-html')
})

test('Facebook 데이터만 있으면 facebook', async () => {
  expect(await kindOf({ 'facebook_activity/x.json': json({}) })).toBe('facebook')
  expect(await kindOf({ 'your_facebook_activity/posts/your_posts_1.json': json([]) })).toBe('facebook')
})

test('Facebook과 Instagram 통합 내보내기는 Instagram으로 분석하고 Facebook 파일은 버린다', async () => {
  const zip = zipSync({
    'your_facebook_activity/connections/followers_and_following/following.json': json({ relationships_following: [{ title: 'fb.only' }] }),
    [PATHS.following]: json({ relationships_following: [{ title: 'ig.a', string_list_data: [{ timestamp: 1 }] }] }),
  })
  const { names, json: entries } = await readInputs([asFile(zip)])
  expect(classifyInput(names)).toBe('instagram-json')
  expect(parseExport(entries).following?.map((f) => f.username)).toEqual(['ig.a'])
})

test('무관한 ZIP은 unknown', async () => {
  expect(await kindOf({ 'readme.txt': strToU8('hi'), 'photos/a.jpg': new Uint8Array(1) })).toBe('unknown')
  expect(await kindOf({ 'data/config.json': json({}) })).toBe('unknown')
})

test('classifyInput 판별 표', () => {
  expect(classifyInput(['connections/followers_and_following/followers_1.json'])).toBe('instagram-json')
  expect(classifyInput(['followers_1.json', 'following.json'])).toBe('instagram-json')
  expect(classifyInput(['facebook_activity/x.json', 'your_instagram_activity/messages/inbox/a_1/message_1.json'])).toBe('instagram-json')
  expect(classifyInput(['connections/followers_and_following/followers_1.html'])).toBe('instagram-html')
  expect(classifyInput(['facebook_activity/x.json'])).toBe('facebook')
  expect(classifyInput(['readme.txt'])).toBe('unknown')
  expect(classifyInput([])).toBe('unknown')
})

test('진단 정보에는 오류 종류, 최상위 폴더, JSON 개수, 브라우저 종류만 있다', () => {
  const names = [
    'connections/followers_and_following/followers_1.json',
    'your_instagram_activity/messages/inbox/abc_123/message_1.json',
    'media/posts/202001/a.jpg',
    'instagram-abc_123-2026-12-07-x/connections/following.json',
  ]
  const ua =
    'Mozilla/5.0 (Linux; Android 14; SM-S918N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36 NAVER(inapp; search; 2000; 12.10.1)'
  const text = diagnostics(names, 'corrupt-zip', ua)
  expect(text).not.toContain('abc_123')
  expect(text).not.toContain('SM-S918N')
  expect(text).toContain('corrupt-zip')
  // 다시 압축한 폴더 이름(instagram-아이디-날짜)은 아이디를 가린다.
  expect(text).toContain('최상위 폴더: connections, instagram-…, media, your_instagram_activity')
  expect(text).toContain('JSON 개수: 3')
  expect(text).toContain('NAVER 앱 (Android)')
})
