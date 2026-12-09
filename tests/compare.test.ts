import { expect, test } from 'vitest'
import {
  compareSnapshots,
  compareWith,
  InvalidSnapshotError,
  isSafari,
  snapshotFromJson,
  snapshotToJson,
  toSnapshot,
  type Snapshot,
} from '../src/metrics/compare'
import { pickLatest } from '../src/store/snapshots'
import { parseExport } from '../src/parse/export'
import { makeExport } from './fixtures/build'

const people = (...names: string[]) => names.map((username, i) => ({ username, since: 1_600_000_000 + i }))
const snap = (o: Partial<Snapshot> = {}): Snapshot => ({ username: 'me', takenAt: 1000, followers: [], following: [], threads: [], ...o })
const ids = (xs: { username: string }[] | null) => xs?.map((x) => x.username)

test('비교: 새 팔로워, 양쪽에서 함께 사라진 사람, 언팔에서 함께 사라진 사람은 빠진다', () => {
  const d = compareSnapshots(
    snap({ followers: people('a', 'b', 'c'), following: people('b', 'c') }),
    snap({ followers: people('a', 'd'), following: [] }),
  )
  expect(ids(d.newFollowers)).toEqual(['d'])
  expect(ids(d.goneBoth)).toEqual(['b', 'c'])
  expect(ids(d.unfollowed)).toEqual([])
})

test('언팔: 이전 팔로워에 있었고 지금 팔로워에 없는 사람', () => {
  const d = compareSnapshots(snap({ followers: people('a') }), snap({ followers: [] }))
  expect(ids(d.unfollowed)).toEqual(['a'])
  expect(d.unfollowed![0].since).toBe(1_600_000_000) // 이전 기록의 날짜를 쓴다
})

test('새로 사라진 대화: 같은 대화 ID가 정상 이름에서 "Instagram 사용자"가 되면 이전 표시 이름을 보여준다', () => {
  const d = compareSnapshots(
    snap({ threads: [{ id: '1', partner: '민지', vanished: false }, { id: '2', partner: 'Instagram 사용자', vanished: true }] }),
    snap({ threads: [{ id: '1', partner: 'Instagram 사용자', vanished: true }, { id: '2', partner: 'Instagram 사용자', vanished: true }] }),
  )
  expect(d.newlyVanished).toEqual([{ id: '1', partner: '민지' }])
})

test('한쪽에 파일이 없으면 그 항목은 비교하지 않는다(모두 언팔로 나오지 않게)', () => {
  const d = compareSnapshots(snap({ followers: people('a'), following: people('a'), threads: [] }), snap({ followers: null, following: people('a'), threads: null }))
  expect(d.newFollowers).toBeNull()
  expect(d.unfollowed).toBeNull()
  expect(d.goneBoth).toBeNull()
  expect(d.newlyVanished).toBeNull()
})

const dms = [
  { folder: 'minji_111', participants: ['민지', '지어낸 이름'], messages: [['민지', 1_700_000_000_000, '비밀 본문 하나'], ['지어낸 이름', 1_700_000_100_000, '비밀 본문 둘']] as [string, number, string][] },
  { folder: 'instagramuser_222', participants: ['Instagram 사용자', '지어낸 이름'], messages: [['Instagram 사용자', 1_700_000_200_000, '비밀 본문 셋']] as [string, number, string][] },
  { folder: 'group_333', participants: ['가', '나', '지어낸 이름'], messages: [['가', 1_700_000_300_000, '비밀 본문 넷']] as [string, number, string][] },
]

test('스냅샷: 아이디·날짜, 1:1 대화의 ID와 상대 표시 이름만 담고 DM 원문은 없다', () => {
  const d = parseExport(makeExport({ username: 'fixture.me', followers: [['f.a']], following: ['g.a'], dms }))
  const s = toSnapshot(d)
  expect(s.username).toBe('fixture.me')
  expect(s.takenAt).toBe(d.exportedAt)
  expect(ids(s.followers)).toEqual(['f.a'])
  expect(s.followers![0].since).toBeGreaterThan(0)
  expect(s.threads).toEqual([
    { id: '111', partner: '민지', vanished: false },
    { id: '222', partner: 'Instagram 사용자', vanished: true },
  ])
  expect(JSON.stringify(s)).not.toContain('비밀 본문')
  expect(snapshotToJson(s)).not.toContain('비밀 본문')
})

test('DM이 없는 내보내기는 threads가 null', () => {
  expect(toSnapshot(parseExport(makeExport())).threads).toBeNull()
})

test('기록 파일 왕복', () => {
  const s = snap({ followers: people('a', 'b'), following: null, threads: [{ id: '1', partner: '민지', vanished: false }] })
  const text = snapshotToJson(s)
  expect(JSON.parse(text)).toMatchObject({ format: 'followNote-snapshot', version: 1 })
  expect(snapshotFromJson(text)).toEqual(s)
})

test('잘못된 기록 파일은 원인과 함께 거절한다', () => {
  const reason = (text: string) => {
    try {
      snapshotFromJson(text)
    } catch (e) {
      expect(e).toBeInstanceOf(InvalidSnapshotError)
      return (e as InvalidSnapshotError).reason
    }
    throw new Error('거절하지 않음')
  }
  expect(reason('not json')).toBe('not-json')
  expect(reason('{"a":1}')).toBe('not-snapshot')
  expect(reason(JSON.stringify({ format: 'followNote-snapshot', version: 2, snapshot: snap() }))).toBe('newer-version')
  expect(reason(JSON.stringify({ format: 'followNote-snapshot', version: 1, snapshot: { username: 'me' } }))).toBe('broken')
  expect(reason(JSON.stringify({ format: 'followNote-snapshot', version: 1, snapshot: { ...snap(), followers: [{ username: 1 }] } }))).toBe('broken')
})

test('기록 파일을 읽을 때 모르는 필드는 버린다', () => {
  const text = JSON.stringify({ format: 'followNote-snapshot', version: 1, snapshot: { ...snap({ threads: [{ id: '1', partner: 'x', vanished: false, text: '본문' } as never] }), extra: '본문' } })
  expect(JSON.stringify(snapshotFromJson(text))).not.toContain('본문')
})

test('비교 기준: 앞에 온 것(이전 ZIP → 기록 파일 → 저장된 기록)을 쓰고, 내 아이디가 다르면 비교하지 않는다', () => {
  const cur = snap({ followers: people('a', 'b') })
  // 기준은 이번(takenAt 1000)보다 먼저 내보낸 것이어야 비교한다.
  const zip = { snapshot: snap({ takenAt: 500, followers: people('a') }), source: 'zip' as const }
  const file = { snapshot: snap({ takenAt: 500, followers: people('z') }), source: 'file' as const }
  const r = compareWith(cur, [null, zip, file])
  expect(r.kind === 'diff' && ids(r.diff.newFollowers)).toEqual(['b'])
  expect(r.kind === 'diff' && r.base.source).toBe('zip')
  expect(compareWith(cur, [null, null]).kind).toBe('none')
  const other = compareWith(cur, [{ snapshot: snap({ username: 'someone', takenAt: 500 }), source: 'file' }, zip])
  expect(other).toMatchObject({ kind: 'other-account', base: { source: 'file' } })
})

test('저장된 기록 고르기: 이번보다 앞선 것 중 최신, 같은 시각의 것(같은 내보내기)은 쓰지 않는다', () => {
  const list = [snap({ takenAt: 1 }), snap({ takenAt: 5 }), snap({ takenAt: 9 })]
  expect(pickLatest(list, 9)?.takenAt).toBe(5)
  expect(pickLatest(list, 7)?.takenAt).toBe(5)
  expect(pickLatest([snap({ takenAt: 9 })], 9)).toBeNull()
  expect(pickLatest([], 9)).toBeNull()
})

test('Safari 판별: iOS의 모든 브라우저와 macOS Safari는 WebKit 저장소 정책을 따른다', () => {
  expect(isSafari('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1')).toBe(true)
  expect(isSafari('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/120.0 Mobile/15E148 Safari/604.1')).toBe(true)
  expect(isSafari('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15')).toBe(true)
  expect(isSafari('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36')).toBe(false)
  expect(isSafari('Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36')).toBe(false)
  expect(isSafari('Mozilla/5.0 (Windows NT 10.0; rv:120.0) Gecko/20100101 Firefox/120.0')).toBe(false)
})

// DOM 테스트 환경이 없어 화면 문구는 원문으로 확인한다. 실제 렌더링은 브라우저에서 본다.
const view = import.meta.glob<string>('../src/ui/views/compare.ts', { query: '?raw', import: 'default', eager: true })['../src/ui/views/compare.ts']

test('비교 화면: 추정 배지와 SPEC 안내 문구를 쓴다', () => {
  for (const s of ['비활성화한 계정이 섞여 있을 수 있음', '아이디를 바꾼 계정은', '차단 또는 계정 삭제', '2~4주 뒤에 다시 받아 오세요', '7일', '저장된 기록 모두 삭제', '기록 파일 저장', '기록 파일 불러오기'])
    expect(view).toContain(s)
  expect(view.match(/estimateBadge\(/g)?.length).toBeGreaterThanOrEqual(3)
})
