import type { Thread } from '../parse/types'
import { isGroup } from './vanished'

// 기준값. 화면 문구(views/dm.ts criteria)도 이 값에서 만든다.
// 실데이터 두 계정 분포로 확인해 그대로 둔다(근거 docs/calibration.md): 3~6시간에서 "먼저 말 건" 비율이 안정적이고,
// 24시간 안에 답장의 88~96%가 들고, 50개는 1:1 메시지 수 상위 4분의 1 경계, 90일이면 멀어진 사람이 1:1 상대의 8~15%다.
export const DM_DEFAULTS = { sessionGapHours: 6, replyCapHours: 24, driftMinMessages: 50, driftQuietDays: 90 }
export type DmOptions = typeof DM_DEFAULTS

/** 1:1 대화 하나의 지표. 시각은 ms. */
export interface PartnerStats {
  threadId: string
  box: Thread['box']
  partner: string // 표시 이름. 사라진 상대는 "Instagram 사용자" 그대로
  total: number
  mine: number
  theirs: number
  monthly: Record<string, number> // 'YYYY-MM' → 개수, 로컬 시간대 기준
  sessions: number
  initiatedByMe: number | null // 세션 중 내가 시작한 비율 0..1, 세션 0개면 null
  myReplyMin: number | null // 답장 시간 중앙값(분)
  theirReplyMin: number | null
  first: number
  last: number
  drifted: boolean
}

export interface GroupStats {
  threadId: string
  title: string
  total: number
  mine: number
  last: number
}

const pad = (n: number) => String(n).padStart(2, '0')
export const monthKey = (ms: number): string => {
  const d = new Date(ms)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`
}

function median(xs: number[]): number | null {
  if (!xs.length) return null
  xs.sort((a, b) => a - b)
  const m = xs.length >> 1
  return xs.length % 2 ? xs[m] : (xs[m - 1] + xs[m]) / 2
}

/**
 * 1:1 대화 상대별 지표. 단체방, 메시지가 없는 대화, 나와의 채팅(상대가 나뿐)은 빠진다. 정렬은 total 내림차순.
 * - 세션: 첫 메시지, 또는 직전 메시지와 sessionGapHours 이상 떨어진 메시지에서 시작. 시작한 사람은 그 메시지의 발신자.
 * - 답장 시간: 발신자가 바뀌는 지점의 시간 차. replyCapHours를 넘으면 제외. 현재 메시지가 내 것이면 내 답장.
 * - 멀어짐: total >= driftMinMessages 이고 exportedAt - last >= driftQuietDays.
 */
export function dmStats(threads: Thread[], meName: string, exportedAt: number, opts: Partial<DmOptions> = {}): PartnerStats[] {
  const o = { ...DM_DEFAULTS, ...opts }
  const gap = o.sessionGapHours * 3600e3
  const cap = o.replyCapHours * 3600e3
  return threads
    .filter((t) => !isGroup(t) && t.messages.length > 0)
    .map((t) => {
      const monthly: Record<string, number> = {}
      const myReplies: number[] = []
      const theirReplies: number[] = []
      let mine = 0
      let sessions = 0
      let myStarts = 0
      t.messages.forEach((m, i) => {
        const me = m.sender === meName
        if (me) mine++
        const k = monthKey(m.ts)
        monthly[k] = (monthly[k] ?? 0) + 1
        const prev = t.messages[i - 1]
        if (!prev || m.ts - prev.ts >= gap) {
          sessions++
          if (me) myStarts++
        }
        if (prev && prev.sender !== m.sender && m.ts - prev.ts <= cap) (me ? myReplies : theirReplies).push(m.ts - prev.ts)
      })
      const total = t.messages.length
      const last = t.messages[total - 1].ts
      const toMin = (ms: number | null) => (ms === null ? null : ms / 60e3)
      return {
        threadId: t.id,
        box: t.box,
        partner: t.participants.find((p) => p !== meName) ?? t.title,
        total,
        mine,
        theirs: total - mine,
        monthly,
        sessions,
        initiatedByMe: sessions ? myStarts / sessions : null,
        myReplyMin: toMin(median(myReplies)),
        theirReplyMin: toMin(median(theirReplies)),
        first: t.messages[0].ts,
        last,
        drifted: total >= o.driftMinMessages && exportedAt - last >= o.driftQuietDays * 86_400e3,
      }
    })
    .filter((s) => s.partner !== meName)
    .sort((a, b) => b.total - a.total)
}

/** 단체방(참여자 3명 이상) 참여량. 총량 내림차순. */
export function groupStats(threads: Thread[], meName: string): GroupStats[] {
  return threads
    .filter(isGroup)
    .map((t) => ({
      threadId: t.id,
      title: t.title,
      total: t.messages.length,
      mine: t.messages.filter((m) => m.sender === meName).length,
      last: t.messages.at(-1)?.ts ?? 0,
    }))
    .sort((a, b) => b.total - a.total)
}

/** 결과 카드(#20)용 전체 DM 총량. 단체방 포함 모든 대화. */
export function dmTotals(threads: Thread[], meName: string): { total: number; mine: number; threads: number } {
  let total = 0
  let mine = 0
  for (const t of threads) {
    total += t.messages.length
    for (const m of t.messages) if (m.sender === meName) mine++
  }
  return { total, mine, threads: threads.length }
}

/** 결과 카드(#20)용 가장 활발한 시간대: 모든 메시지의 로컬 시(0~23) 중 최다. 같으면 이른 시간. 메시지가 없으면 null. */
export function activeHour(threads: Thread[]): { hour: number; count: number } | null {
  const hours = new Array<number>(24).fill(0)
  for (const t of threads) for (const m of t.messages) hours[new Date(m.ts).getHours()]++
  const count = Math.max(...hours)
  return count ? { hour: hours.indexOf(count), count } : null
}
