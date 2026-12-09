// 요약 탭 지표 (#18). 다른 탭의 지표 함수를 그대로 써서 숫자만 센다.
import { L } from '../i18n'
import type { ExportData, FollowEntry } from '../parse/types'
import { dmStats } from './dm'
import { followStatus } from './follow'
import { securityReport } from './security'
import { vanishedThreads } from './vanished'

export type RangeKind = 'followers' | 'following' | 'dm' | 'login' | 'account' | 'activity'
export interface DataRange {
  kind: RangeKind
  from: number // ms
  to: number // ms
}

const RANGE_LABELS: Record<RangeKind, [string, string]> = {
  followers: ['팔로워', 'Followers'],
  following: ['팔로잉', 'Following'],
  dm: ['DM', 'DMs'],
  login: ['로그인·로그아웃 기록', 'Logins and logouts'],
  account: ['계정 변경 이력', 'Account changes'],
  activity: ['계정 활동', 'Account activity'],
}

/** 데이터 종류 이름. 언어가 바뀌면 다시 그리므로 그릴 때 부른다. */
export const rangeLabel = (kind: RangeKind): string => L(...RANGE_LABELS[kind])

const toMs = (xs: { ts: number }[] | null): number[] | null => xs && xs.map((x) => x.ts * 1000)

/** 데이터 종류별 가장 이른·늦은 날짜(ms). 날짜가 하나라도 있는 종류만, RANGE_LABELS 순서로. 날짜 0(없음)은 뺀다. */
export function dataRanges(d: ExportData): DataRange[] {
  const account = d.status || d.privacy || d.profileChanges ? [...(toMs(d.status) ?? []), ...(toMs(d.privacy) ?? []), ...(toMs(d.profileChanges) ?? [])] : null
  const sources: [RangeKind, number[] | null][] = [
    ['followers', d.followers && d.followers.map((f) => f.since * 1000)],
    ['following', d.following && d.following.map((f) => f.since * 1000)],
    ['dm', d.threads && d.threads.flatMap((t) => t.messages.map((m) => m.ts))],
    ['login', toMs(d.logins)],
    ['account', account],
    ['activity', toMs(d.activity)],
  ]
  return sources.flatMap(([kind, ts]) => {
    let from = Infinity
    let to = 0
    for (const t of ts ?? []) if (t > 0) [from, to] = [Math.min(from, t), Math.max(to, t)] // DM은 수십만 개라 spread 대신 반복문
    return to ? [{ kind, from, to }] : []
  })
}

/** 모든 종류가 내보낸 날 기준 1년 안에서 시작하면, 내보낼 때 기간을 "전체"보다 짧게 골랐을 수 있다(새 계정이어도 그렇다). */
export const looksShortPeriod = (ranges: DataRange[], exportedAt: number): boolean =>
  ranges.length > 0 && ranges.every((r) => r.from >= exportedAt - 366 * 86_400e3)

/** 바로 가기 카드의 숫자. 필요한 파일이 없으면 null. */
export function shortcutCounts(d: ExportData): { notFollowingBack: number | null; vanished: number | null; drifted: number | null; rareDevices: number | null } {
  return {
    notFollowingBack: d.followers && d.following ? followStatus(d.followers, d.following).notFollowingBack.length : null,
    vanished: d.threads && vanishedThreads(d.threads, d.me.name).length,
    drifted: d.threads && dmStats(d.threads, d.me.name, d.exportedAt).filter((p) => p.drifted).length,
    rareDevices: securityReport(d)?.devices.filter((g) => g.rare).length ?? null,
  }
}

export interface FollowCounts { followers: number; following: number; mutual: number; notFollowingBack: number; fans: number }

/** 요약 머리의 팔로우 숫자. 이번 내보내기와 지난 기록(스냅샷)에 같이 써서 변화를 낸다. 둘 중 하나라도 없으면 null. */
export function followCounts(followers: FollowEntry[] | null, following: FollowEntry[] | null): FollowCounts | null {
  if (!followers || !following) return null
  const s = followStatus(followers, following)
  return { followers: followers.length, following: following.length, mutual: s.mutual.length, notFollowingBack: s.notFollowingBack.length, fans: s.fans.length }
}
