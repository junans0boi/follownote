import { VANISHED_NAMES } from '../parse/export'
import type { Message, Thread } from '../parse/types'

export { VANISHED_NAMES }

/** 사라진 사람 한 명(대화 하나). first·last는 ms, 메시지가 없으면 0. */
export interface VanishedThread {
  threadId: string
  box: Thread['box']
  mine: number
  theirs: number
  first: number
  last: number
  preview: Message[] // 마지막 5개, 오름차순
}

/** 단체방(참여자 3명 이상). 1:1 대화만 사람 단위 지표를 낸다. */
export const isGroup = (t: Thread): boolean => t.participants.length > 2

/** 1:1 대화 중 상대가 "Instagram 사용자"로 표시된 대화. 마지막 대화가 최근인 순서. */
export function vanishedThreads(threads: Thread[], meName: string): VanishedThread[] {
  return threads
    .filter((t) => !isGroup(t) && [...t.participants, ...t.messages.map((m) => m.sender)].some((n) => n !== meName && VANISHED_NAMES.includes(n)))
    .map((t) => {
      const mine = t.messages.filter((m) => m.sender === meName).length
      return {
        threadId: t.id,
        box: t.box,
        mine,
        theirs: t.messages.length - mine,
        first: t.messages[0]?.ts ?? 0,
        last: t.messages.at(-1)?.ts ?? 0,
        preview: t.messages.slice(-5),
      }
    })
    .sort((a, b) => b.last - a.last)
}
