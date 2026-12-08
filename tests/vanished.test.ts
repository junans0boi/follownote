import { expect, test } from 'vitest'
import type { Thread } from '../src/parse/types'
import { vanishedThreads } from '../src/metrics/vanished'

const thread = (id: string, participants: string[], senders: string[], box: Thread['box'] = 'inbox'): Thread => ({
  id,
  folder: `x_${id}`,
  box,
  title: participants[0],
  participants,
  messages: senders.map((sender, i) => ({ sender, ts: Number(id) * 1000 + i, text: `${i}` })),
})

test('사라진 사람 한국어: 나/상대 메시지 수, 처음·마지막 시각, 미리보기', () => {
  const [v] = vanishedThreads([thread('1', ['Instagram 사용자', '나'], ['나', 'Instagram 사용자', '나'], 'message_requests')], '나')
  expect(v).toMatchObject({ threadId: '1', box: 'message_requests', mine: 2, theirs: 1, first: 1000, last: 1002 })
  expect(v.preview).toHaveLength(3)
})

test('영어 표기 "Instagram User"도 같다', () => {
  expect(vanishedThreads([thread('1', ['Instagram User', '나'], ['나', 'Instagram User', '나'])], '나')[0]).toMatchObject({ mine: 2, theirs: 1 })
})

test('미리보기는 마지막 5개, 목록은 마지막 대화가 최근인 순서', () => {
  const senders = Array.from({ length: 8 }, (_, i) => (i % 2 ? '나' : 'Instagram 사용자'))
  const out = vanishedThreads([thread('1', ['Instagram 사용자', '나'], senders), thread('2', ['Instagram 사용자', '나'], ['Instagram 사용자'])], '나')
  expect(out.map((v) => v.threadId)).toEqual(['2', '1'])
  expect(out[1].preview.map((m) => m.text)).toEqual(['3', '4', '5', '6', '7'])
})

test('단체방과 정상 상대는 빠진다', () => {
  const out = vanishedThreads(
    [thread('1', ['Instagram 사용자', '민지', '나'], ['Instagram 사용자', '나']), thread('2', ['민지', '나'], ['민지', '나'])],
    '나',
  )
  expect(out).toEqual([])
})

// DOM 테스트 환경이 없어 화면 문구는 원문으로 확인한다. 실제 렌더링은 브라우저에서 본다.
const view = import.meta.glob<string>('../src/ui/views/vanished.ts', { query: '?raw', import: 'default', eager: true })['../src/ui/views/vanished.ts']

test('사라진 사람 화면: SPEC 문구, 추정 배지, DM 없음 안내를 쓴다', () => {
  expect(view).toContain("'차단했거나 계정을 삭제·비활성화한 사람 (구분 불가)'")
  expect(view).toContain('estimateBadge(')
  expect(view).toContain('if (d.threads === null) return el.replaceChildren(title, noDmData(d.dmSkippedLoose))')
})
