import { expect, test } from 'vitest'
import { cardAlt, cardData, cardLines, hourLabel } from '../src/metrics/card'
import type { ExportData, FollowEntry, Thread } from '../src/parse/types'

const T0 = new Date(2026, 0, 10, 23).getTime() // 로컬 23시
const users = (...names: string[]): FollowEntry[] => names.map((username) => ({ username, since: 0 }))
const thread = (id: string, participants: string[], senders: string[], ts = T0): Thread => ({
  id,
  folder: `x_${id}`,
  box: 'inbox',
  title: participants[0],
  participants,
  messages: senders.map((sender) => ({ sender, ts })),
})
const data = (p: Partial<ExportData>): ExportData => ({
  me: { username: 'me', name: '나' },
  followers: null,
  following: null,
  threads: null,
  insights: null,
  logins: null,
  status: null,
  privacy: null,
  profileChanges: null,
  activity: null,
  names: null,
  exportedAt: 0,
  exportedFileAt: 0,
  dmSkippedLoose: false,
  ...p,
})

test('맞팔률은 서로 팔로우 / 팔로잉을 정수 %로 반올림한다', () => {
  // 팔로잉 3명 중 2명 맞팔 = 66.67% → 67
  const c = cardData(data({ followers: users('a', 'b', 'x'), following: users('a', 'b', 'c') }))
  expect(c.mutual).toEqual({ rate: 67, mutual: 2, following: 3 })
  expect(cardData(data({ followers: users('a'), following: users('a', 'b', 'c', 'd', 'e', 'f', 'g', 'h') })).mutual?.rate).toBe(13) // 12.5 → 13
})

test('팔로잉이 없거나 0명이면 맞팔률을 빼고, DM이 없으면 DM 총량과 시간대를 뺀다', () => {
  expect(cardData(data({ followers: users('a'), following: null })).mutual).toBeNull()
  expect(cardData(data({ followers: users('a'), following: [] })).mutual).toBeNull()
  expect(cardData(data({ followers: null, following: users('a') })).mutual).toBeNull()
  const c = cardData(data({ threads: null }))
  expect(c.dm).toBeNull()
  expect(c.topHour).toBeNull()
  expect(cardLines(c)).toEqual([])
})

test('DM 총량은 단체방 포함 모든 메시지, 시간대는 가장 많은 로컬 시', () => {
  const c = cardData(data({ threads: [thread('1', ['민지', '나'], ['나', '민지', '나']), thread('2', ['a', 'b', '나'], ['a'])] }))
  expect(c.dm).toEqual({ total: 4, threads: 2 })
  expect(c.topHour).toBe(23)
  expect(cardLines(c).map((l) => l.label)).toEqual(['DM 총량', '가장 활발한 시간대'])
})

test('상대 이름은 기본으로 넣지 않고, 켜면 가장 많이 대화한 1:1 상대(사라진 사람 제외)를 넣는다', () => {
  const threads = [
    thread('1', ['Instagram 사용자', '나'], ['나', '나', '나', '나']),
    thread('2', ['민지', '나'], ['나', '민지']),
    thread('3', ['서연', '나'], ['서연']),
  ]
  const d = data({ threads })
  expect(cardData(d).partner).toBeNull()
  expect(cardLines(cardData(d)).some((l) => l.value === '민지')).toBe(false)
  expect(cardData(d, { showPartner: true }).partner).toBe('민지')
  expect(cardLines(cardData(d, { showPartner: true })).at(-1)).toEqual({ label: '가장 많이 대화한 상대', value: '민지' })
})

test('줄과 대체 텍스트: 숫자를 읽을 수 있는 문장으로', () => {
  const c = cardData(data({ followers: users('a', 'b'), following: users('a', 'b', 'c', 'd'), threads: [thread('1', ['민지', '나'], ['나'])] }))
  expect(cardLines(c)).toEqual([
    { label: '맞팔률', value: '50%', note: '팔로잉 4명 중 2명' },
    { label: 'DM 총량', value: '1건', note: '대화 1개' },
    { label: '가장 활발한 시간대', value: '오후 11시', note: '메시지를 가장 많이 주고받은 시간' },
  ])
  expect(cardAlt(c)).toBe('팔로우노트 결과 카드. 맞팔률 50%, DM 총량 1건, 가장 활발한 시간대 오후 11시')
})

test('시간대 표기: 0시는 오전 12시, 12시는 오후 12시', () => {
  expect([0, 9, 12, 13].map(hourLabel)).toEqual(['오전 12시', '오전 9시', '오후 12시', '오후 1시'])
})
