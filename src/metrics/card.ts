import { L, locale, plural } from '../i18n'
import type { ExportData } from '../parse/types'
import { activeHour, dmStats, dmTotals } from './dm'
import { followStatus } from './follow'
import { VANISHED_NAMES } from './vanished'

/** 결과 카드(#20)에 넣을 숫자. null인 항목은 데이터가 없어 카드에서 뺀다. */
export interface CardData {
  mutual: { rate: number; mutual: number; following: number } | null // rate: 정수 %
  dm: { total: number; threads: number } | null
  topHour: number | null // 로컬 0~23
  partner: string | null // 사용자가 켰을 때만. 가장 많이 대화한 1:1 상대 표시 이름
}
export interface CardLine {
  label: string
  value: string
  note?: string
}

/** 다른 사람 이름(partner)은 showPartner를 켤 때만 채운다. */
export function cardData(d: ExportData, opts: { showPartner?: boolean } = {}): CardData {
  const following = d.following?.length ?? 0
  const mutual = d.followers && following ? followStatus(d.followers, d.following!).mutual.length : null
  const threads = d.threads
  return {
    mutual: mutual === null ? null : { rate: Math.round((mutual / following) * 100), mutual, following },
    dm: threads ? { total: dmTotals(threads, d.me.name).total, threads: threads.length } : null,
    topHour: threads ? (activeHour(threads)?.hour ?? null) : null,
    partner: opts.showPartner ? topPartner(d) : null,
  }
}

/** 가장 많이 대화한 1:1 상대 표시 이름. 사라진 사람("Instagram 사용자")은 건너뛴다. 없으면 null. */
export function topPartner(d: ExportData): string | null {
  if (!d.threads) return null
  return dmStats(d.threads, d.me.name, d.exportedAt).find((p) => !VANISHED_NAMES.includes(p.partner))?.partner ?? null
}

export const hourLabel = (h: number): string => L(`${h < 12 ? '오전' : '오후'} ${h % 12 || 12}시`, `${h % 12 || 12} ${h < 12 ? 'AM' : 'PM'}`)
const num = (n: number): string => n.toLocaleString(locale())

/** 카드에 그릴 줄. 데이터가 없는 항목은 빠진다. 그리기(ui/card.ts)와 대체 텍스트가 같은 줄을 쓴다. */
export function cardLines(c: CardData): CardLine[] {
  const lines: CardLine[] = []
  if (c.mutual) lines.push({
      label: L('맞팔률', 'Follow-back rate'),
      value: `${c.mutual.rate}%`,
      note: L(`팔로잉 ${num(c.mutual.following)}명 중 ${num(c.mutual.mutual)}명`, `${num(c.mutual.mutual)} of ${plural(c.mutual.following, 'person', 'people')} you follow`),
    })
  if (c.dm) lines.push({ label: L('DM 총량', 'Total DMs'), value: L(`${num(c.dm.total)}건`, num(c.dm.total)), note: L(`대화 ${num(c.dm.threads)}개`, plural(c.dm.threads, 'chat', 'chats')) })
  if (c.topHour !== null) lines.push({ label: L('가장 활발한 시간대', 'Most active hour'), value: hourLabel(c.topHour), note: L('메시지를 가장 많이 주고받은 시간', 'When you send and get the most messages') })
  if (c.partner) lines.push({ label: L('가장 많이 대화한 상대', 'Person you talk to most'), value: c.partner })
  return lines
}

/** 미리보기 img의 alt. */
export const cardAlt = (c: CardData): string => `${L('팔로우노트 결과 카드', 'FollowNote result card')}. ${cardLines(c).map((l) => `${l.label} ${l.value}`).join(', ')}`
