import { expect, test } from 'vitest'
import { activeHour, dmStats, dmTotals, DM_DEFAULTS, groupStats } from '../src/metrics/dm'
import { parseExport } from '../src/parse/export'
import type { Thread } from '../src/parse/types'
import { criteria, fillMonths, fmtMinutes, pickPartners } from '../src/ui/views/dm'
import { makeExport } from './fixtures/build'

const h = 3600e3
const min = 60e3
const DAY = 24 * h
const T0 = new Date(2026, 0, 10, 12).getTime() // 로컬 2026-01-10 12시

const thread = (id: string, participants: string[], msgs: [string, number][], box: Thread['box'] = 'inbox', title = participants[0]): Thread => ({
  id,
  folder: `x_${id}`,
  box,
  title,
  participants,
  messages: msgs.map(([sender, ts]) => ({ sender, ts })),
})
const one = (msgs: [string, number][], exportedAt = T0 + 10 * DAY) => dmStats([thread('1', ['민지', '나'], msgs)], '나', exportedAt)[0]

test('총량: 나/상대 메시지 수, 처음·마지막 시각', () => {
  expect(one([['나', T0], ['민지', T0 + h], ['민지', T0 + 2 * h]])).toMatchObject({ threadId: '1', partner: '민지', total: 3, mine: 1, theirs: 2, first: T0, last: T0 + 2 * h })
})

test('세션 시작: 나@0, 상대@1h, 상대@10h, 나@11h면 세션 2개, 내가 시작한 비율 0.5', () => {
  const s = one([['나', T0], ['민지', T0 + h], ['민지', T0 + 10 * h], ['나', T0 + 11 * h]])
  expect(s.sessions).toBe(2)
  expect(s.initiatedByMe).toBe(0.5)
})

test('세션 간격은 sessionGapHours 이상부터 새 세션이다', () => {
  const gap = DM_DEFAULTS.sessionGapHours * h
  expect(one([['나', T0], ['민지', T0 + gap - 1]]).sessions).toBe(1)
  expect(one([['나', T0], ['민지', T0 + gap]]).sessions).toBe(2)
})

test('답장 중앙값: 상대@0, 나@10분, 상대@40분, 나@30h면 내 답장 10분(30h는 cap 제외), 상대 30분', () => {
  const s = one([['민지', T0], ['나', T0 + 10 * min], ['민지', T0 + 40 * min], ['나', T0 + 30 * h]])
  expect(s.myReplyMin).toBe(10)
  expect(s.theirReplyMin).toBe(30)
})

test('답장 중앙값: 짝수 개면 가운데 두 값의 평균, 답장이 없으면 null', () => {
  const s = one([['민지', T0], ['나', T0 + 10 * min], ['민지', T0 + 20 * min], ['나', T0 + 50 * min]])
  expect(s.myReplyMin).toBe(20) // 10분, 30분
  expect(one([['나', T0], ['나', T0 + min]]).theirReplyMin).toBeNull()
})

test('멀어짐: 60개, 마지막이 내보내기 100일 전이면 true. 40개면 false. 최근이면 false', () => {
  const msgs = (n: number): [string, number][] => Array.from({ length: n }, (_, i) => [i % 2 ? '나' : '민지', T0 + i * min])
  const last = T0 + 59 * min
  expect(one(msgs(60), last + 100 * DAY).drifted).toBe(true)
  expect(one(msgs(40), T0 + 39 * min + 100 * DAY).drifted).toBe(false)
  expect(one(msgs(60), last + 10 * DAY).drifted).toBe(false)
})

test('월별: 2026-01 메시지 2개와 2026-02 메시지 1개', () => {
  const feb = new Date(2026, 1, 3).getTime()
  expect(one([['나', T0], ['민지', T0 + h], ['나', feb]]).monthly).toEqual({ '2026-01': 2, '2026-02': 1 })
})

test('단체방과 빈 대화는 빠지고, 사라진 상대는 이름 그대로 남는다. 정렬은 총량 내림차순', () => {
  const out = dmStats(
    [
      thread('1', ['민지', '나'], [['민지', T0]]),
      thread('2', ['Instagram 사용자', '나'], [['나', T0], ['Instagram 사용자', T0 + min]]),
      thread('3', ['민지', '수아', '나'], [['나', T0], ['수아', T0], ['민지', T0]]),
      thread('4', ['하늘', '나'], []),
    ],
    '나',
    T0,
  )
  expect(out.map((s) => [s.threadId, s.partner])).toEqual([['2', 'Instagram 사용자'], ['1', '민지']])
})

test('상대 이름은 참여자에서 나를 뺀 사람, 없으면 제목', () => {
  expect(dmStats([thread('1', ['나'], [['나', T0]], 'inbox', '하늘')], '나', T0)[0].partner).toBe('하늘')
})

test('나와의 채팅(참여자도 제목도 나뿐)은 상대가 없어 1:1 지표에서 빠진다', () => {
  // 실데이터 두 계정 모두 이런 대화가 하나씩 있었다(#21)
  expect(dmStats([thread('1', ['나'], [['나', T0], ['나', T0 + h]], 'inbox', '나')], '나', T0)).toEqual([])
})

test('단체방 참여량: 내 메시지 수/전체, 마지막 날짜. 총량 내림차순', () => {
  const out = groupStats(
    [
      thread('1', ['민지', '나'], [['민지', T0]]),
      thread('2', ['a', 'b', '나'], [['나', T0], ['a', T0 + h]], 'inbox', '동아리'),
      thread('3', ['a', 'b', '나'], [['나', T0], ['a', T0 + h], ['b', T0 + 2 * h]], 'inbox', '반 모임'),
    ],
    '나',
  )
  expect(out).toEqual([
    { threadId: '3', title: '반 모임', total: 3, mine: 1, last: T0 + 2 * h },
    { threadId: '2', title: '동아리', total: 2, mine: 1, last: T0 + h },
  ])
})

test('결과 카드용 전체 DM 총량: 단체방 포함 모든 대화', () => {
  const threads = [thread('1', ['민지', '나'], [['민지', T0], ['나', T0]]), thread('2', ['a', 'b', '나'], [['a', T0]])]
  expect(dmTotals(threads, '나')).toEqual({ total: 3, mine: 1, threads: 2 })
})

test('결과 카드용 가장 활발한 시간대: 로컬 0~23시 중 최다, 같으면 이른 시간. 메시지가 없으면 null', () => {
  const at = (hour: number) => new Date(2026, 0, 1, hour, 30).getTime()
  const threads = [thread('1', ['민지', '나'], [['민지', at(9)], ['나', at(23)], ['나', at(23)], ['민지', at(2)], ['나', at(2)]])]
  expect(activeHour(threads)).toEqual({ hour: 2, count: 2 })
  expect(activeHour([])).toBeNull()
})

test('parseExport에서 dmStats까지: fixture DM', () => {
  const d = parseExport(
    makeExport({
      name: '나',
      dms: [{ folder: 'minji_1', participants: ['민지', '나'], messages: [['민지', T0, '안녕'], ['나', T0 + 5 * min, '응']] }],
    }),
  )
  const [s] = dmStats(d.threads!, d.me.name, d.exportedAt)
  expect(s).toMatchObject({ partner: '민지', total: 2, mine: 1, theirs: 1, myReplyMin: 5, initiatedByMe: 0 })
})

// ---------- 화면 순수 함수 ----------

test('빈 달을 0으로 채워 처음 달부터 마지막 달까지 잇는다 (연도 넘김 포함)', () => {
  expect(fillMonths({ '2025-11': 2, '2026-02': 1 })).toEqual([['2025-11', 2], ['2025-12', 0], ['2026-01', 0], ['2026-02', 1]])
  expect(fillMonths({})).toEqual([])
})

test('상대 검색(대소문자 무시)과 정렬: 메시지 많은 순 / 최근 대화 순', () => {
  const s = dmStats(
    [
      thread('1', ['Mina', '나'], [['Mina', T0], ['나', T0 + h], ['Mina', T0 + 2 * h]]),
      thread('2', ['하늘', '나'], [['하늘', T0 + 5 * h]]),
    ],
    '나',
    T0,
  )
  expect(pickPartners(s, '', 'total').map((p) => p.partner)).toEqual(['Mina', '하늘'])
  expect(pickPartners(s, '', 'recent').map((p) => p.partner)).toEqual(['하늘', 'Mina'])
  expect(pickPartners(s, ' mi ', 'total').map((p) => p.partner)).toEqual(['Mina'])
})

test('답장 시간 표기', () => {
  expect(fmtMinutes(null)).toBe('데이터 없음')
  expect(fmtMinutes(0.4)).toBe('1분 미만')
  expect(fmtMinutes(12.4)).toBe('12분')
  expect(fmtMinutes(80)).toBe('1시간 20분')
  expect(fmtMinutes(120)).toBe('2시간')
})

test('기준 문구는 DM_DEFAULTS 값에서 만든다', () => {
  const c = criteria({ ...DM_DEFAULTS, sessionGapHours: 8, driftQuietDays: 120 }).join(' ')
  expect(c).toContain('8시간')
  expect(c).toContain('120일')
  expect(c).toContain(`${DM_DEFAULTS.driftMinMessages}개`)
  expect(c).toContain(`${DM_DEFAULTS.replyCapHours}시간`)
})
