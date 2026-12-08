import { expect, test } from 'vitest'
import { dataRanges, followCounts, looksShortPeriod, shortcutCounts } from '../src/metrics/summary'
import { parseExport } from '../src/parse/export'
import { readJsonEntries } from '../src/input/readZip'
import { asFile, makeExport, makeExportZip, type ExportOpts } from './fixtures/build'

const ms = (iso: string) => Date.parse(iso)
const sec = (iso: string) => ms(iso) / 1000

// ---------- 인사이트 파서 ----------

test('한국어 인사이트: 프로필 방문 "1,234" → 1234, 팔로우·팔로우 취소·기간', () => {
  const d = parseExport(makeExport({ insights: { period: '9월 8일 - 12월 6일', profileVisits: '1,234', follows: '12', unfollows: '3' } }))
  expect(d.insights).toEqual({ period: '9월 8일 - 12월 6일', profileVisits: 1234, follows: 12, unfollows: 3 })
})

test('영어 인사이트: Profile visits "63" → 63 (키 대소문자 무시)', () => {
  const d = parseExport(makeExport({ insights: { lang: 'en', period: 'Sep 8 - Dec 6', profileVisits: '63', follows: '1,005', unfollows: '0' } }))
  expect(d.insights).toEqual({ period: 'Sep 8 - Dec 6', profileVisits: 63, follows: 1005, unfollows: 0 })
})

test('ZIP에서 깨진 한국어 키도 복원해 읽는다', async () => {
  const { json } = await readJsonEntries(asFile(makeExportZip({ insights: { profileVisits: '7', unfollows: '2' } })))
  const d = parseExport(json)
  expect(d.insights?.profileVisits).toBe(7)
  expect(d.insights?.unfollows).toBe(2)
})

test('숫자가 아닌 값과 없는 키는 undefined, 인사이트 파일이 없으면 null', () => {
  const d = parseExport(makeExport({ insights: { profileVisits: '약 10', follows: '' } }))
  expect(d.insights?.profileVisits).toBeUndefined()
  expect(d.insights?.follows).toBeUndefined()
  expect(d.insights?.unfollows).toBeUndefined()
  expect(parseExport(makeExport()).insights).toBeNull()
})

// ---------- 종류별 기간 ----------

const WIDE: ExportOpts = {
  followers: [['a', 'b']],
  following: ['c'],
  dms: [
    {
      folder: 'friend_1',
      participants: ['친구', '지어낸 이름'],
      messages: [
        ['친구', ms('2024-01-05'), '안녕'],
        ['지어낸 이름', ms('2024-03-20'), '응'],
      ],
    },
  ],
  logins: [
    { ts: sec('2022-06-01'), ip: '10.0.0.1', ua: 'x' },
    { kind: 'logout', ts: sec('2023-02-01'), ip: '10.0.0.1', ua: 'x' },
  ],
  statusChanges: [{ ts: sec('2021-05-01'), type: 'inactivate' }],
  profileChanges: [{ ts: sec('2025-01-01'), field: 'Username', from: 'old', to: 'new' }],
}

test('종류별 기간: DM 2024-01~2024-03, 로그인은 로그인·로그아웃 합쳐서, 계정 변경은 상태·공개·프로필 변경 합쳐서', () => {
  const r = Object.fromEntries(dataRanges(parseExport(makeExport(WIDE))).map((x) => [x.kind, [x.from, x.to]]))
  expect(r.dm).toEqual([ms('2024-01-05'), ms('2024-03-20')])
  expect(r.login).toEqual([ms('2022-06-01'), ms('2023-02-01')])
  expect(r.account).toEqual([ms('2021-05-01'), ms('2025-01-01')])
  expect(r.followers![0]).toBeLessThan(r.followers![1]) // fixture 팔로우 날짜는 2020-09부터 하루씩
  expect(Object.keys(r)).toEqual(['followers', 'following', 'dm', 'login', 'account'])
})

test('종류별 기간: DM이 없으면 dm 항목이 없고, 날짜 0인 항목은 무시한다', () => {
  const d = parseExport(makeExport({ ...WIDE, dms: undefined }))
  expect(dataRanges(d).map((x) => x.kind)).not.toContain('dm')
  d.logins!.push({ kind: 'login', ts: 0, ip: '', userAgent: '' })
  expect(dataRanges(d).find((x) => x.kind === 'login')?.from).toBe(ms('2022-06-01'))
})

test('짧은 기간 추정: 모든 종류가 최근 1년 안에서 시작하면 true', () => {
  const now = ms('2026-12-07')
  expect(looksShortPeriod([{ kind: 'dm', from: ms('2026-09-01'), to: now }, { kind: 'login', from: ms('2026-03-01'), to: now }], now)).toBe(true)
  expect(looksShortPeriod([{ kind: 'dm', from: ms('2026-09-01'), to: now }, { kind: 'followers', from: ms('2020-01-01'), to: now }], now)).toBe(false)
  expect(looksShortPeriod([], now)).toBe(false)
})

// ---------- 바로 가기 수 ----------

test('바로 가기 수: 맞팔 아님, 사라진 사람, 멀어진 사람, 드문 기기', () => {
  const me = '지어낸 이름'
  const old = ms('2025-01-01')
  const chatty = Array.from({ length: 60 }, (_, i) => [i % 2 ? me : '옛친구', old + i * 60_000, 'x'] as [string, number, string])
  const d = parseExport(
    makeExport({
      name: me,
      followers: [['a', 'b']],
      following: ['a', 'x', 'y'],
      dms: [
        { folder: 'instagramsayongja_1', participants: ['Instagram 사용자', me], messages: [['Instagram 사용자', old, 'hi'], [me, old + 1, 'yo']] },
        { folder: 'yetchingu_2', participants: ['옛친구', me], messages: chatty },
        { folder: 'now_3', participants: ['요즘친구', me], messages: [[me, ms('2026-12-01'), 'hi']] },
      ],
      logins: [
        { ts: sec('2026-11-01'), ip: '10.0.0.1', ua: 'Instagram 1 (iPhone14,5; iOS 17_4)' },
        { ts: sec('2026-11-02'), ip: '10.0.0.1', ua: 'Instagram 1 (iPhone14,5; iOS 17_4)' },
        { ts: sec('2026-11-03'), ip: '10.0.0.1', ua: 'Instagram 1 (iPhone14,5; iOS 17_4)' },
        { ts: sec('2026-11-04'), ip: '172.16.0.1', ua: 'Mozilla/5.0 (Windows NT 10.0) Chrome/120.0 Safari/537.36' },
      ],
    }),
  )
  expect(shortcutCounts(d)).toEqual({ notFollowingBack: 2, vanished: 1, drifted: 1, rareDevices: 1 })
})

test('바로 가기 수: 파일이 없는 항목은 null', () => {
  const d = parseExport(makeExport({ omit: ['following'] }))
  expect(shortcutCounts(d)).toEqual({ notFollowingBack: null, vanished: null, drifted: null, rareDevices: null })
})

// ---------- 요약 머리 숫자와 지난 기록 대비 변화 ----------

test('팔로우 숫자: 맞팔 아님·나만 받음·서로 팔로우를 센다. 파일이 없으면 null', () => {
  const f = (...xs: string[]) => xs.map((username) => ({ username, since: 0 }))
  expect(followCounts(f('a', 'b', 'c'), f('b', 'c', 'd', 'e'))).toEqual({ followers: 3, following: 4, mutual: 2, notFollowingBack: 2, fans: 1 })
  expect(followCounts(null, f('a'))).toBeNull()
  expect(followCounts(f('a'), null)).toBeNull()
})
