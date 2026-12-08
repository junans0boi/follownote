import { expect, test } from 'vitest'
import { parseExport } from '../src/parse/export'
import { readJsonEntries } from '../src/input/readZip'
import { asFile, makeExport, makeExportZip, type DmThreadOpt } from './fixtures/build'

const ME = '지어낸 이름' // makeExport의 기본 name
const minji: DmThreadOpt = {
  folder: 'minji_17845',
  participants: ['민지', ME],
  messages: [
    [ME, 30, '셋'],
    ['민지', 20, '둘'],
    [ME, 10, '하나'],
  ],
  split: [2, 1],
}

test('한 대화가 여러 파일로 나뉘어 있으면 합치고 시간 오름차순으로 정렬한다', () => {
  const d = parseExport(makeExport({ dms: [minji] }))
  expect(d.threads).toHaveLength(1)
  const t = d.threads![0]
  expect(t.messages.map((m) => m.ts)).toEqual([10, 20, 30])
  expect(t.messages[0]).toEqual({ sender: ME, ts: 10, text: '하나' })
  expect(t).toMatchObject({ id: '17845', folder: 'minji_17845', box: 'inbox', title: '민지', participants: ['민지', ME] })
})

test('받은편지함과 메시지 요청을 모두 읽고 구분한다. 텍스트 없는 메시지는 text가 없다', () => {
  const d = parseExport(
    makeExport({
      dms: [minji, { folder: 'instagramsayongja_99', box: 'message_requests', participants: ['Instagram 사용자', ME], messages: [['Instagram 사용자', 5]] }],
    }),
  )
  const req = d.threads!.find((t) => t.box === 'message_requests')!
  expect(req.id).toBe('99')
  expect(req.messages).toEqual([{ sender: 'Instagram 사용자', ts: 5 }])
  expect(d.threads!.map((t) => t.box).sort()).toEqual(['inbox', 'message_requests'])
})

test('DM이 없는 내보내기는 threads가 null이다', () => {
  expect(parseExport(makeExport()).threads).toBeNull()
})

test('exportedAt에 메시지 시각도 들어간다', () => {
  const late = Date.UTC(2030, 0, 1)
  const d = parseExport(makeExport({ dms: [{ folder: 'a_1', participants: ['a', ME], messages: [['a', late]] }] }))
  expect(d.exportedAt).toBe(late)
})

test('DM의 "나"가 아이디로 표시되는 계정이면 me.name을 아이디로 맞춘다', () => {
  const d = parseExport(makeExport({ username: 'me.id', name: '프로필 이름', dms: [{ folder: 'a_1', participants: ['a', 'me.id'], messages: [['me.id', 1, '안녕']] }] }))
  expect(d.me).toEqual({ username: 'me.id', name: 'me.id' })
})

test('내 정보 파일이 없으면 가장 많은 대화에 참여한 이름을 "나"로 쓴다', () => {
  const dms: DmThreadOpt[] = [
    { folder: 'a_1', participants: ['a', '나'], messages: [['a', 1]] },
    { folder: 'b_2', participants: ['Instagram 사용자', '나'], messages: [['Instagram 사용자', 2]] },
    { folder: 'c_3', participants: ['Instagram 사용자', '나'], messages: [['Instagram 사용자', 3]] },
  ]
  expect(parseExport(makeExport({ omit: ['personal'], dms })).me.name).toBe('나')
})

test('ZIP에서 깨진 한글 DM을 복원해 읽는다', async () => {
  const zip = makeExportZip({ dms: [minji] })
  const d = parseExport((await readJsonEntries(asFile(zip))).json)
  expect(d.threads![0].messages.map((m) => m.text)).toEqual(['하나', '둘', '셋'])
  expect(d.threads![0].title).toBe('민지')
})
