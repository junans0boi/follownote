// 최종 리뷰(데이터·로직) 지적별 회귀 테스트. 지적 번호를 테스트 이름 앞에 붙인다.
import { expect, test } from 'vitest'
import { MixedExportsError } from '../src/input/readZip'
import { compareSnapshots, compareWith, toSnapshot, type Snapshot } from '../src/metrics/compare'
import { parseExport } from '../src/parse/export'
import { fixDeep } from '../src/parse/text'
import { pickLatest, saveSnapshot } from '../src/store/snapshots'
import { inputErrorKind } from '../src/ui/inputError'
import { afterClear, initialSave } from '../src/ui/views/compare'
import { fillMonths } from '../src/ui/views/dm'
import { makeExport, PATHS } from './fixtures/build'

const snap = (o: Partial<Snapshot> = {}): Snapshot => ({ username: 'me', takenAt: 1000, followers: [], following: [], threads: [], ...o })
const people = (n: number) => Array.from({ length: n }, (_, i) => ({ username: `u${i}`, since: 1_600_000_000 + i }))

// DOM 테스트 환경이 없어 화면 코드는 원문으로 확인한다. 실제 렌더링은 브라우저에서 본다.
const raw = import.meta.glob<string>(
  ['../src/ui/components.ts', '../src/ui/inputError.ts', '../src/ui/views/compare.ts', '../src/ui/views/dm.ts', '../src/ui/views/vanished.ts'],
  { query: '?raw', import: 'default', eager: true },
)
const src = (name: string) => raw[`../src/ui/${name}`]

// ---- I1 스냅샷 시각 ----

test('I1 스냅샷 시각은 내보낸 시각(exportedFileAt)을 쓰고, 없으면 데이터 안 최댓값을 쓴다', () => {
  const d = parseExport(makeExport(), { fileAt: 1_800_000_000_000 })
  expect(d.exportedFileAt).toBe(1_800_000_000_000)
  expect(toSnapshot(d).takenAt).toBe(1_800_000_000_000)
  const old = parseExport(makeExport())
  expect(old.exportedFileAt).toBe(0)
  expect(toSnapshot(old).takenAt).toBe(old.exportedAt)
})

test('I1 기준(이전 ZIP·기록 파일)이 이번 것보다 새로우면 비교하지 않고 따로 알린다', () => {
  const r = compareWith(snap({ takenAt: 1000 }), [{ snapshot: snap({ takenAt: 2000 }), source: 'zip' }])
  expect(r).toMatchObject({ kind: 'newer-base', base: { source: 'zip' } })
  expect(src('views/compare.ts')).toContain('이전 기록이 이번 것보다 최근이에요. 파일을 바꿔 골랐는지 확인해 주세요')
})

test('같은 내보내기(같은 내보낸 시각)는 자기 자신과 비교하지 않고 첫 분석으로 본다', () => {
  expect(compareWith(snap({ takenAt: 1000 }), [{ snapshot: snap({ takenAt: 1000 }), source: 'saved' }]).kind).toBe('none')
  expect(pickLatest([snap({ takenAt: 9 })], 9)).toBeNull()
})

test('내 정보 파일이 없어 아이디가 비어 있으면 스냅샷을 저장하지 않는다', async () => {
  await expect(saveSnapshot(snap({ username: '' }))).resolves.toBeUndefined() // IndexedDB를 건드리지 않고 끝난다
  expect(initialSave(true, '')).toBe('no-id')
  expect(initialSave(true, 'me')).toBe('saved')
  expect(initialSave(false, 'me')).toBe('off')
})

// ---- I2 ----

test('I2 비교는 큰 목록에서도 빠르다 (Set을 항목마다 만들지 않는다)', () => {
  const many = people(3000)
  const t = performance.now()
  const d = compareSnapshots(snap({ followers: many, following: many }), snap({ followers: many.slice(10), following: many.slice(5) }))
  expect(performance.now() - t).toBeLessThan(200)
  expect(d.goneBoth).toHaveLength(5)
  expect(d.unfollowed).toHaveLength(5)
})

// ---- I3 ----

test('I3 아주 큰 목록도 인자 펼치기 없이 읽는다 (RangeError 없음)', () => {
  const n = 300_000
  const list = Array.from({ length: n }, (_, i) => ({ string_list_data: [{ value: `u${i}`, timestamp: 1_600_000_000 }] }))
  expect(parseExport(new Map([[PATHS.followers(1), list]])).followers).toHaveLength(n)
})

// ---- I7 타임스탬프 ----

test('I7 범위 밖 타임스탬프는 버린다: 메시지는 빼고, 초 단위 필드는 0(날짜 없음)으로', () => {
  const m = makeExport({
    followers: [['ok.a']],
    dms: [{ folder: 'minji_1', participants: ['민지', '지어낸 이름'], messages: [['민지', 1e16, 'x'], ['민지', 1_700_000_000_000, 'y'], ['민지', -5, 'z']] }],
    profileActivity: [{ ts: 1e14, type: 'x' }],
  })
  m.set(PATHS.followers(2), [{ string_list_data: [{ value: 'big.ts', timestamp: 1e14 }] }])
  m.set(PATHS.login, { account_history_login_history: [{ string_map_data: { Time: { timestamp: 1e14 }, 'IP Address': { value: '0.0.0.0' } } }] })
  const d = parseExport(m)
  expect(d.threads![0].messages.map((x) => x.ts)).toEqual([1_700_000_000_000])
  expect(d.followers?.find((f) => f.username === 'big.ts')?.since).toBe(0)
  expect(d.activity?.[0].ts).toBe(0)
  expect(d.logins?.[0].ts).toBe(0)
  expect(d.exportedAt).toBe(1_700_000_000_000)
})

test('I7 fillMonths는 반복 상한이 있다', () => {
  expect(fillMonths({ '1970-01': 1, '9999-12': 1 }).length).toBeLessThanOrEqual(1200)
  expect(fillMonths({ abc: 1, zzz: 2 }).length).toBeLessThanOrEqual(1200) // 고치기 전에는 끝나지 않던 입력
})

// ---- I5 낱개 DM ----

test('I5 낱개 파일로 DM을 못 읽었으면 다시 요청이 아니라 ZIP 그대로 올리라고 안내한다', () => {
  expect(src('components.ts')).toContain('낱개 파일로는 DM을 읽을 수 없어요. ZIP을 압축 풀지 말고 그대로 올려 주세요')
  expect(src('views/dm.ts')).toContain('noDmData(d.dmSkippedLoose)')
  expect(src('views/vanished.ts')).toContain('noDmData(d.dmSkippedLoose)')
})

// ---- I6 ----

test('I6 다른 날 받은 내보내기가 섞이면 따로 안내한다', () => {
  expect(inputErrorKind(new MixedExportsError())).toBe('mixed-exports')
  expect(inputErrorKind(new Error('x'))).toBe('read-failed')
  expect(src('inputError.ts')).toContain("다른 날 받은 내보내기가 섞였어요")
  expect(src('inputError.ts')).toContain("예전 것은 '이전 ZIP 선택'으로 올려 주세요")
})

// ---- M3 ----

test('M3 fixDeep은 __proto__ 키를 보통 키로 남기고 프로토타입을 바꾸지 않는다', () => {
  const v = fixDeep(JSON.parse('{"__proto__": {"polluted": 1}, "a": 1}')) as Record<string, unknown>
  expect(Object.getPrototypeOf(v)).toBe(Object.prototype)
  expect(Object.keys(v)).toEqual(['__proto__', 'a'])
  expect((v as { polluted?: number }).polluted).toBeUndefined()
})

// ---- M6 ----

test('M6 저장된 기록을 모두 지우면 메모리의 저장된 기록도 비운다', () => {
  const s = { saved: { snapshot: snap(), source: 'saved' as const }, save: 'saved' as const }
  afterClear(s)
  expect(s).toEqual({ saved: null, save: 'cleared' })
  expect(src('views/compare.ts')).toMatch(/afterClear\(s\)\s*\n\s*renderCompare\(el, d\)/)
})

// ---- 오류 안내 문구·초점 ----

test('오류 정보 복사: 문의처 없는 문구를 쓰지 않고, 복사 실패 상자에 초점을 옮겨 내용을 고른다', () => {
  const t = src('inputError.ts')
  expect(t).not.toContain('문의할 때')
  expect(t).toContain('도움을 요청할 때 함께 붙여 넣어 주세요')
  expect(t).toMatch(/\.focus\(\)/)
  expect(t).toMatch(/\.select\(\)/)
})

// ---- 비교 화면 접근성 ----

test('비교 화면 접근성: 다시 그릴 때 alert 제거, 대화상자 설명 연결, h2 패널 제목, 맞팔 탭과 같은 행 구조, hidden 속성, setDisabled', () => {
  const t = src('views/compare.ts')
  expect(t).toContain("removeAttribute('role')")
  expect(t).toContain("'aria-describedby': 'confirm-desc'")
  expect(t).toContain("h('h2', { class: 'panel__title', text: L('기록', 'Records') })")
  expect(t).toContain("'list__row follow-row'")
  expect(t).not.toContain('style.display')
  expect(t).toContain('clear.hidden')
  expect(t).toContain('setDisabled')
})
