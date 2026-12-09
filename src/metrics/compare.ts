import type { ExportData, FollowEntry } from '../parse/types'
import { isGroup, vanishedThreads } from './vanished'

/**
 * 스냅샷: 한 번의 분석에서 남기는 기록. DM 원문은 담지 않는다.
 * null은 그 파일이 내보내기에 없었다는 뜻이라, 비교에서 그 항목을 건너뛴다.
 */
export interface SnapshotThread { id: string; partner: string; vanished: boolean }
export interface Snapshot {
  username: string
  takenAt: number // 내보낸 시각(ms) = ExportData.exportedFileAt, 모르면 exportedAt. 정렬·표시·저장 키에 쓴다
  followers: FollowEntry[] | null
  following: FollowEntry[] | null
  threads: SnapshotThread[] | null // 1:1 대화만
}

/** 비교 결과. 항목이 null이면 이전이나 이번 기록에 그 데이터가 없어 비교하지 않았다. */
export interface SnapshotDiff {
  newFollowers: FollowEntry[] | null // 이번 기록의 날짜(나를 팔로우한 날)
  unfollowed: FollowEntry[] | null // 이전 기록의 날짜
  goneBoth: FollowEntry[] | null // 양쪽에서 함께 사라진 사람. 이전 팔로워 쪽 날짜
  newlyVanished: { id: string; partner: string }[] | null // partner는 이전 표시 이름
}

export function toSnapshot(d: ExportData): Snapshot {
  const vanished = new Set(vanishedThreads(d.threads ?? [], d.me.name).map((v) => v.threadId))
  return {
    username: d.me.username,
    takenAt: d.exportedFileAt || d.exportedAt,
    followers: d.followers?.map(({ username, since }) => ({ username, since })) ?? null,
    following: d.following?.map(({ username, since }) => ({ username, since })) ?? null,
    threads:
      d.threads
        ?.filter((t) => !isGroup(t))
        .map((t) => ({ id: t.id, partner: t.participants.find((p) => p !== d.me.name) ?? t.title, vanished: vanished.has(t.id) })) ?? null,
  }
}

const names = (xs: FollowEntry[] | null) => new Set(xs?.map((x) => x.username))

export function compareSnapshots(prev: Snapshot, cur: Snapshot): SnapshotDiff {
  const pf = prev.followers, cf = cur.followers, pg = prev.following, cg = cur.following
  // 아이디 Set은 한 번씩만 만든다(filter 안에서 만들면 O(n·m)).
  const pfs = names(pf), cfs = names(cf), pgs = names(pg), cgs = names(cg)
  const goneBoth = pf && cf && pg && cg ? pf.filter((x) => pgs.has(x.username) && !cfs.has(x.username) && !cgs.has(x.username)) : null
  const gone = names(goneBoth)
  const before = new Map(prev.threads?.map((t) => [t.id, t]))
  return {
    newFollowers: pf && cf ? cf.filter((x) => !pfs.has(x.username)) : null,
    unfollowed: pf && cf ? pf.filter((x) => !cfs.has(x.username) && !gone.has(x.username)) : null,
    goneBoth,
    newlyVanished:
      prev.threads && cur.threads
        ? cur.threads.flatMap((t) => {
            const p = before.get(t.id)
            return t.vanished && p && !p.vanished ? [{ id: t.id, partner: p.partner }] : []
          })
        : null,
  }
}

/** 비교 기준이 어디서 왔는지. 우선순위는 이전 ZIP → 기록 파일 → 저장된 기록(IndexedDB). */
export interface Baseline { snapshot: Snapshot; source: 'zip' | 'file' | 'saved' }
export type Comparison =
  | { kind: 'diff'; diff: SnapshotDiff; base: Baseline }
  | { kind: 'other-account'; base: Baseline }
  | { kind: 'newer-base'; base: Baseline } // 기준이 이번 것보다 나중에 내보낸 것. 파일을 바꿔 고른 경우라 비교하지 않는다
  | { kind: 'none' }

/**
 * bases는 우선순위 순서로 넘긴다. 처음 있는 것 하나만 쓰고, 내 아이디가 다르면 비교하지 않는다.
 * 내보낸 시각이 이번과 같은 기준은 같은 내보내기라 건너뛴다(자기 자신과 비교하지 않는다).
 */
export function compareWith(cur: Snapshot, bases: (Baseline | null)[]): Comparison {
  const base = bases.find((b) => b !== null && b.snapshot.takenAt !== cur.takenAt)
  if (!base) return { kind: 'none' }
  if (base.snapshot.username !== cur.username) return { kind: 'other-account', base }
  if (base.snapshot.takenAt > cur.takenAt) return { kind: 'newer-base', base }
  return { kind: 'diff', diff: compareSnapshots(base.snapshot, cur), base }
}

// --- 기록 파일 ---

const FORMAT = 'followNote-snapshot'
const VERSION = 1

export function snapshotToJson(s: Snapshot): string {
  return JSON.stringify({ format: FORMAT, version: VERSION, snapshot: s })
}

export type InvalidSnapshotReason = 'not-json' | 'not-snapshot' | 'newer-version' | 'broken'
export class InvalidSnapshotError extends Error {
  constructor(readonly reason: InvalidSnapshotReason) {
    super(`잘못된 기록 파일: ${reason}`)
    this.name = 'InvalidSnapshotError'
  }
}

/** 기록 파일은 사용자가 고른 믿을 수 없는 입력이라 모양을 모두 확인하고, 아는 필드만 골라 담는다. */
export function snapshotFromJson(text: string): Snapshot {
  let v: unknown
  try {
    v = JSON.parse(text)
  } catch {
    throw new InvalidSnapshotError('not-json')
  }
  const o = v as Record<string, unknown> | null
  if (!o || typeof o !== 'object' || o.format !== FORMAT) throw new InvalidSnapshotError('not-snapshot')
  if (o.version !== VERSION) throw new InvalidSnapshotError(typeof o.version === 'number' && o.version > VERSION ? 'newer-version' : 'broken')
  const s = o.snapshot as Record<string, unknown> | null
  const bad = (): never => { throw new InvalidSnapshotError('broken') }
  if (!s || typeof s !== 'object' || typeof s.username !== 'string' || typeof s.takenAt !== 'number') bad()
  const listOf = <T>(x: unknown, item: (e: Record<string, unknown>) => T | undefined): T[] | null =>
    x === null ? null : Array.isArray(x) ? x.map((e) => (e && typeof e === 'object' && item(e as Record<string, unknown>)) || bad()) : bad()
  const follow = (e: Record<string, unknown>) =>
    typeof e.username === 'string' && typeof e.since === 'number' ? { username: e.username, since: e.since } : undefined
  return {
    username: s!.username as string,
    takenAt: s!.takenAt as number,
    followers: listOf(s!.followers, follow),
    following: listOf(s!.following, follow),
    threads: listOf(s!.threads, (e) =>
      typeof e.id === 'string' && typeof e.partner === 'string' && typeof e.vanished === 'boolean' ? { id: e.id, partner: e.partner, vanished: e.vanished } : undefined,
    ),
  }
}

/** Safari 저장소 정책(7일 동안 안 쓰면 삭제)을 따르는 브라우저. iOS는 모든 브라우저가 WebKit이다. */
export const isSafari = (ua: string): boolean => /AppleWebKit/.test(ua) && !/Chrome\/|Android/.test(ua)
