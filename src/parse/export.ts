import type { ExportData, FollowEntry } from './types'

/**
 * 파일 하나를 맡는 파서.
 * - file: 경로의 마지막 마디(파일 이름)에 맞춘다. 낱개 JSON은 경로가 없어서 이름으로만 고른다.
 * - key: 최상위 키. 이 키가 있어야 쓴다. undefined면 최상위가 배열이어야 한다.
 * - apply: 찾은 값을 d에 넣는다. 같은 파서에 파일이 여러 개(followers_1, _2…)면 경로 순서대로 여러 번 불린다.
 */
export interface FileParser {
  file: RegExp
  key?: string
  apply(d: ExportData, value: unknown, path: string): void
}

// 이후 티켓은 여기에 줄을 더한다 (DM, 인사이트, 보안).
export const PARSERS: FileParser[] = [
  {
    file: /^followers_\d+\.json$/,
    apply: (d, v) => (d.followers ??= []).push(...followEntries(v, (_e, s) => s.value)),
  },
  {
    file: /^following\.json$/,
    key: 'relationships_following',
    apply: (d, v) => (d.following ??= []).push(...followEntries(v, (e, s) => e.title || s.value)),
  },
  {
    file: /^personal_information\.json$/,
    key: 'profile_user',
    apply: (d, v) => {
      const m = obj(arr(v)[0]).string_map_data
      d.me = { username: str(obj(obj(m).Username).value), name: str(obj(obj(m).Name).value) }
    },
  },
]

/** readJsonEntries가 꺼낸 JSON 묶음(경로 → 값)을 ExportData 하나로 정규화한다. */
export function parseExport(json: Map<string, unknown>): ExportData {
  const d: ExportData = {
    me: { username: '', name: '' },
    followers: null,
    following: null,
    threads: null,
    insights: null,
    logins: null,
    status: null,
    privacy: null,
    profileChanges: null,
    activity: null,
    exportedAt: 0,
  }
  const paths = [...json.keys()].sort(new Intl.Collator('en', { numeric: true }).compare)
  for (const path of paths) {
    if (`/${path}`.includes('/threads/')) continue // Threads 앱 데이터. 파일 이름이 Instagram 것과 겹친다.
    const name = path.slice(path.lastIndexOf('/') + 1)
    const value = json.get(path)
    for (const p of PARSERS) {
      if (!p.file.test(name)) continue
      const body = p.key === undefined ? (Array.isArray(value) ? value : undefined) : obj(value)[p.key]
      if (Array.isArray(body)) p.apply(d, body, path)
    }
  }
  const times = [...(d.followers ?? []), ...(d.following ?? [])].map((f) => f.since * 1000)
  d.exportedAt = times.reduce((a, b) => Math.max(a, b), 0)
  return d
}

// 내보내기 JSON은 믿을 수 없는 입력이라 모양이 달라도 던지지 않고 빈 값으로 넘긴다.
type Obj = Record<string, unknown>
const obj = (v: unknown): Obj => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Obj) : {})
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])
const str = (v: unknown): string => (typeof v === 'string' ? v : '')

/** string_list_data[0]에서 아이디와 시각을 꺼낸다. 아이디 위치는 파일마다 달라 pick으로 고른다. */
function followEntries(list: unknown, pick: (entry: Obj, data: Obj) => unknown): FollowEntry[] {
  return arr(list).flatMap((x) => {
    const e = obj(x)
    const s = obj(arr(e.string_list_data)[0])
    const username = str(pick(e, s))
    return username ? [{ username, since: Number(s.timestamp) || 0 }] : []
  })
}
