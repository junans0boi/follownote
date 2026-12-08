// 실데이터 검증(#21). REAL_EXPORT=<ZIP 경로>가 있을 때만 돈다. 기준값 근거는 docs/calibration.md.
// 출력은 개수·날짜 범위·분포만. 아이디, 이름, IP, User Agent, 메시지 본문은 출력하지 않는다.
// 선택: REAL_EXPECT=<메시지 수>/<스레드 수> 를 주면 그 값과 맞는지 확인한다(SPEC §9).
import { expect, test } from 'vitest'
import { classifyInput } from '../src/input/classify'
import { readInputs } from '../src/input/readZip'
import { compareSnapshots, snapshotFromJson, snapshotToJson, toSnapshot } from '../src/metrics/compare'
import { activeHour, DM_DEFAULTS, dmStats, dmTotals, groupStats } from '../src/metrics/dm'
import { followStatus } from '../src/metrics/follow'
import { securityReport, SECURITY_DEFAULTS } from '../src/metrics/security'
import { isGroup, VANISHED_NAMES, vanishedThreads } from '../src/metrics/vanished'
import { parseExport } from '../src/parse/export'
import type { Thread } from '../src/parse/types'
import { criteria, fillMonths, fmtMinutes, pickPartners } from '../src/ui/views/dm'
import { pickVisible } from '../src/ui/views/follow'

// @types/node 없이 쓰려고 vitest가 import.meta.env에 넣어 주는 환경변수와 동적 import를 쓴다.
const env = import.meta.env as Record<string, string | undefined>
const path = env.REAL_EXPORT
const basename = (p: string) => p.slice(p.lastIndexOf('/') + 1)
const openAsBlob = async (p: string): Promise<Blob> => ((await import('node:fs' as string)) as { openAsBlob(p: string): Promise<Blob> }).openAsBlob(p)

const q = (xs: number[], ps = [0.5, 0.75, 0.9, 0.95, 0.99]): string => {
  if (!xs.length) return '—'
  const s = [...xs].sort((a, b) => a - b)
  return ps.map((p) => `p${p * 100}=${s[Math.min(s.length - 1, Math.floor(p * s.length))].toFixed(1)}`).join(' ')
}
const share = (xs: number[], f: (x: number) => boolean) => `${xs.filter(f).length}/${xs.length}`
const day = (ms: number) => (ms ? new Date(ms).toISOString().slice(0, 10) : '—')
const range = (ts: number[]) => (ts.length ? `${day(Math.min(...ts))} ~ ${day(Math.max(...ts))}` : '—')

test.skipIf(!path)('실데이터: 파이프라인 전체가 오류 없이 돈다', { timeout: 300_000 }, () =>
  run().catch((e: Error) => {
    // 오류 메시지에 JSON 원문 조각이 섞일 수 있어 이름과 호출 위치만 남긴다.
    throw new Error(`${e.name} (메시지 숨김)\n${e.stack?.split('\n').filter((l) => l.trim().startsWith('at ')).join('\n')}`)
  }),
)

async function run() {
  const log: string[] = []
  const out = (...xs: unknown[]) => log.push(xs.join(' '))
  const t0 = performance.now()
  const file = new File([await openAsBlob(path!)], basename(path!), { type: 'application/zip' })
  const bundle = await readInputs([file])
  const tRead = performance.now()
  expect(classifyInput(bundle.names)).toBe('instagram-json')
  const d = parseExport(bundle.json)
  const tParse = performance.now()
  out(`시간(ms): 읽기 ${Math.round(tRead - t0)}, 파싱 ${Math.round(tParse - tRead)}`)
  out(`항목 ${bundle.names.length}, JSON ${bundle.json.size}, 내보내기 시점 ${day(d.exportedAt)}`)

  // DM 폴더: 앱이 읽는 함(inbox, message_requests) 밖의 함은 개수만 본다.
  const boxes = new Map<string, Set<string>>()
  for (const n of bundle.names) {
    const m = /(?:^|\/)messages\/([^/]+)\/([^/]+)\/message_\d+\.json$/.exec(n)
    if (m) boxes.set(m[1], (boxes.get(m[1]) ?? new Set()).add(m[2]))
  }
  out('DM 함별 폴더 수:', [...boxes].map(([b, s]) => `${b}=${s.size}`).join(' '))

  // 팔로우
  const fs = followStatus(d.followers ?? [], d.following ?? [])
  out(`팔로워 ${d.followers?.length}, 팔로잉 ${d.following?.length}, 맞팔 ${fs.mutual.length}, 맞팔 아님 ${fs.notFollowingBack.length}, 나만 받음 ${fs.fans.length}`)
  out(`팔로우 날짜 범위: ${range([...(d.followers ?? []), ...(d.following ?? [])].filter((f) => f.since).map((f) => f.since * 1000))}`)
  for (const order of ['date', 'name'] as const) for (const xs of [fs.mutual, fs.fans, fs.notFollowingBack]) pickVisible(xs, 'a', order, d.names)
  const named = (d.following ?? []).filter((f) => d.names?.has(f.username)).length
  out(`이름 수집 ${d.names?.size ?? 0}개, 팔로잉 중 이름 있음 ${named}/${d.following?.length ?? 0}`)

  // DM
  const threads = d.threads ?? []
  const meName = d.me.name
  out(`DM 나 판정: ${meName === '' ? '없음' : meName === d.me.username ? '아이디' : '이름 또는 최다 등장'}`)
  const totals = dmTotals(threads, meName)
  out(`스레드 ${totals.threads}, 메시지 ${totals.total} (내가 보낸 것 ${totals.mine}), 기간 ${range(threads.flatMap((t) => t.messages.map((m) => m.ts)))}`)
  out(`함별 스레드: inbox ${threads.filter((t) => t.box === 'inbox').length}, message_requests ${threads.filter((t) => t.box === 'message_requests').length}`)
  out(`가장 활발한 시(로컬): ${activeHour(threads)?.hour}`)
  if (env.REAL_EXPECT) {
    const [msgs, ths] = env.REAL_EXPECT.split('/').map(Number)
    expect({ msgs: totals.total, ths: totals.threads }).toEqual({ msgs, ths })
  }

  // 사라진 사람: 표시 이름 기준(앱) vs 폴더 이름 기준
  const vanished = vanishedThreads(threads, meName)
  const byFolder = threads.filter((t) => /^instagramsayongja_\d+$|^instagramuser_\d+$/.test(t.folder))
  const vIds = new Set(vanished.map((v) => v.threadId))
  out(
    `사라진 사람: 표시 이름 기준 ${vanished.length} (inbox ${vanished.filter((v) => v.box === 'inbox').length}, 요청 ${vanished.filter((v) => v.box === 'message_requests').length}),`,
    `폴더 이름 기준 ${byFolder.length} (단체방 ${byFolder.filter(isGroup).length}), 폴더 기준에만 ${byFolder.filter((t) => !vIds.has(t.id)).length}, 표시 이름 기준에만 ${vanished.filter((v) => !byFolder.some((t) => t.id === v.threadId)).length}`,
  )
  expect(byFolder.filter((t) => !isGroup(t)).length).toBe(vanished.length)

  const partners = dmStats(threads, meName, d.exportedAt)
  const groups = groupStats(threads, meName)
  out(`1:1 ${partners.length}, 단체방 ${groups.length}, 메시지 0개 1:1 ${threads.filter((t) => !isGroup(t) && !t.messages.length).length}`)
  for (const p of pickPartners(partners, '', 'recent')) {
    fillMonths(p.monthly)
    fmtMinutes(p.myReplyMin)
    fmtMinutes(p.theirReplyMin)
  }
  criteria()
  out(`멀어진 사람(현재 기준 ${JSON.stringify(DM_DEFAULTS)}): ${partners.filter((p) => p.drifted).length}명, 그중 사라진 사람 ${partners.filter((p) => p.drifted && VANISHED_NAMES.includes(p.partner)).length}`)
  calibrateDm(threads.filter((t) => !isGroup(t) && t.messages.length), meName, d.exportedAt, out)

  // 보안
  const r = securityReport(d)
  if (r) {
    out(`로그인·로그아웃 ${r.events.length}, 기간 ${range(r.events.map((e) => e.ts * 1000))}, 상태 변경 ${r.status.length}, 공개 전환 ${r.privacy.length}, 프로필 변경 ${r.profileChanges.length}`)
    out(`기기 그룹 ${r.devices.length}, 드문 기기 ${r.devices.filter((g) => g.rare).length} (rareMaxDays=${SECURITY_DEFAULTS.rareMaxDays}), 드문 IP ${r.rareIps.length}/${new Set(r.events.map((e) => e.ip).filter(Boolean)).size}`)
    calibrateSecurity(d.logins ?? [], out)
  }

  // 스냅샷: 같은 것끼리 비교하면 변화 0, 기록 파일 왕복이 같다.
  const snap = toSnapshot(d)
  const diff = compareSnapshots(snap, snap)
  expect([diff.newFollowers?.length, diff.unfollowed?.length, diff.goneBoth?.length, diff.newlyVanished?.length].every((n) => !n)).toBe(true)
  expect(JSON.stringify(snapshotFromJson(snapshotToJson(snap))) === JSON.stringify(snap)).toBe(true) // toEqual은 실패 시 아이디를 출력한다
  out(`스냅샷 크기 ${(snapshotToJson(snap).length / 1024).toFixed(1)}KB, 1:1 대화 ${snap.threads?.length}, 사라짐 표시 ${snap.threads?.filter((t) => t.vanished).length}`)

  console.log(`\n[${basename(path!).slice(0, 10)}…]\n` + log.join('\n'))
}

/** DM 기준값 근거: 간격 분위수와 후보 값별 결과 수. */
function calibrateDm(ones: Thread[], me: string, exportedAt: number, out: (...x: unknown[]) => void) {
  const gapsH: number[] = []
  const replyH: number[] = []
  for (const t of ones)
    t.messages.forEach((m, i) => {
      const p = t.messages[i - 1]
      if (!p) return
      gapsH.push((m.ts - p.ts) / 3600e3)
      if (p.sender !== m.sender) replyH.push((m.ts - p.ts) / 3600e3)
    })
  out(`연속 메시지 간격(시간) ${q(gapsH)}`)
  out(`  간격 ≥1h ${share(gapsH, (x) => x >= 1)}, ≥3h ${share(gapsH, (x) => x >= 3)}, ≥6h ${share(gapsH, (x) => x >= 6)}, ≥12h ${share(gapsH, (x) => x >= 12)}, ≥24h ${share(gapsH, (x) => x >= 24)}`)
  out(`발신자 바뀔 때 간격(시간) ${q(replyH)}`)
  out(`  답장 ≤6h ${share(replyH, (x) => x <= 6)}, ≤12h ${share(replyH, (x) => x <= 12)}, ≤24h ${share(replyH, (x) => x <= 24)}, ≤48h ${share(replyH, (x) => x <= 48)}`)
  const totals = ones.map((t) => t.messages.length)
  const quiet = ones.map((t) => (exportedAt - t.messages.at(-1)!.ts) / 86_400e3)
  out(`1:1 메시지 수 ${q(totals)}`)
  out(`1:1 마지막 대화 후 경과 일 ${q(quiet)}`)
  for (const gap of [3, 6, 12]) {
    const ps = dmStats(ones, me, exportedAt, { sessionGapHours: gap })
    const init = ps.filter((p) => p.sessions >= 5).map((p) => p.initiatedByMe! * 100)
    out(`  세션 간격 ${gap}h: 세션 수 ${q(ps.map((p) => p.sessions), [0.5, 0.9])}, 세션 5개 이상 상대의 내가 먼저 % ${q(init, [0.1, 0.5, 0.9])}`)
  }
  for (const min of [20, 30, 50, 100])
    out(
      `  멀어짐 ${min}개 이상(대상 ${totals.filter((x) => x >= min).length}):`,
      [30, 60, 90, 180, 365].map((days) => `${days}일 ${dmStats(ones, me, exportedAt, { driftMinMessages: min, driftQuietDays: days }).filter((p) => p.drifted).length}`).join(', '),
    )
}

/** 보안 기준값 근거: 기기 그룹·IP 대역별 나타난 날 수 분포와 후보 값별 드문 비율. */
function calibrateSecurity(logins: { ts: number; ip: string }[], out: (...x: unknown[]) => void) {
  const daysBy = (key: (ip: string) => string) => {
    const m = new Map<string, Set<string>>()
    for (const e of logins) if (e.ip) m.set(key(e.ip), (m.get(key(e.ip)) ?? new Set()).add(new Date(e.ts * 1000).toDateString()))
    return m
  }
  const loginDays = new Set(logins.map((e) => new Date(e.ts * 1000).toDateString())).size
  out(`로그인 기록이 있는 날 ${loginDays}`)
  for (const max of [1, 2, 3, 5]) {
    const r = securityReport({ logins } as never, { rareMaxDays: max })!
    const ips = new Set(logins.map((e) => e.ip).filter(Boolean)).size
    out(`  rareMaxDays=${max}: 드문 기기 ${r.devices.filter((g) => g.rare).length}/${r.devices.length}, 드문 IP ${r.rareIps.length}/${ips}`)
  }
  const nets: [string, (ip: string) => string][] = [
    ['IP 그대로', (ip) => ip],
    ['v4 /24·v6 3묶음', (ip) => (ip.includes(':') ? ip.split(':').slice(0, 3).join(':') : ip.split('.').slice(0, 3).join('.'))],
    ['v4 /16·v6 2묶음', (ip) => (ip.includes(':') ? ip.split(':').slice(0, 2).join(':') : ip.split('.').slice(0, 2).join('.'))],
    ['v4 /8·v6 1묶음', (ip) => (ip.includes(':') ? ip.split(':')[0] : ip.split('.')[0])],
  ]
  for (const [label, key] of nets) {
    const ds = [...daysBy(key).values()].map((s) => s.size)
    out(`  대역 ${label}: 대역 ${ds.length}, 나타난 날 ${q(ds, [0.5, 0.9])}, 1일 ${share(ds, (x) => x <= 1)}, ≤2일 ${share(ds, (x) => x <= 2)}, ≤3일 ${share(ds, (x) => x <= 3)}`)
  }
  const v6 = logins.filter((e) => e.ip.includes(':')).length
  out(`  IPv6 기록 ${v6}/${logins.filter((e) => e.ip).length}`)
}
