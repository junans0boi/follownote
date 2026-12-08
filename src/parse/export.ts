import type { ExportData, FollowEntry } from './types'
import type { Message, Thread } from './types'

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
  // DM은 한 대화의 여러 파일을 함께 봐야 해서 PARSERS(파일 하나씩)가 아니라 경로 전체로 읽는다.
  d.threads = parseThreads(json)
  if (d.threads) d.me.name = dmSelf(d.threads, d.me)
  const times = [...(d.followers ?? []), ...(d.following ?? [])].map((f) => f.since * 1000)
  for (const t of d.threads ?? []) for (const m of t.messages) times.push(m.ts)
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

/** 사라진 상대의 표시 이름. 내보내기 언어에 따라 다르다. */
export const VANISHED_NAMES = ['Instagram 사용자', 'Instagram User']

// your_instagram_activity/messages/<함>/<폴더>/message_N.json. 낱개 JSON은 경로가 없어 DM을 읽지 않는다.
const DM_PATH = /(?:^|\/)messages\/(inbox|message_requests)\/([^/]+)\/message_\d+\.json$/

/** DM 파일을 대화별로 합치고 메시지를 시간 오름차순으로 정렬한다. DM 파일이 하나도 없으면 null. */
function parseThreads(json: Map<string, unknown>): Thread[] | null {
  const threads = new Map<string, Thread>()
  for (const [path, value] of json) {
    const hit = DM_PATH.exec(path)
    const v = obj(value)
    if (!hit || !Array.isArray(v.messages)) continue
    const [, box, folder] = hit
    let t = threads.get(`${box}/${folder}`)
    if (!t) {
      t = {
        id: /_(\d+)$/.exec(folder)?.[1] ?? folder,
        folder,
        box: box as Thread['box'],
        title: str(v.title),
        participants: arr(v.participants).map((p) => str(obj(p).name)).filter(Boolean),
        messages: [],
      }
      threads.set(`${box}/${folder}`, t)
    }
    for (const x of v.messages) {
      const e = obj(x)
      const ts = Number(e.timestamp_ms)
      if (!Number.isFinite(ts)) continue
      const m: Message = { sender: str(e.sender_name), ts }
      if (typeof e.content === 'string') m.text = e.content
      t.messages.push(m)
    }
  }
  if (threads.size === 0) return null
  for (const t of threads.values()) t.messages.sort((a, b) => a.ts - b.ts)
  return [...threads.values()]
}

/**
 * DM에서 "나"로 표시되는 이름. 실데이터에서 계정에 따라 내 정보의 이름(Name)이기도, 아이디이기도 했다.
 * 둘 다 DM에 없으면 가장 많은 대화에 나오는 이름을 쓴다(사라진 상대 이름은 제외).
 */
function dmSelf(threads: Thread[], me: ExportData['me']): string {
  const seen = new Map<string, number>()
  for (const t of threads)
    for (const n of new Set([...t.participants, ...t.messages.map((m) => m.sender)])) seen.set(n, (seen.get(n) ?? 0) + 1)
  if (me.name && seen.has(me.name)) return me.name
  if (me.username && seen.has(me.username)) return me.username
  let best = me.name
  let most = 0
  for (const [n, c] of seen) if (c > most && !VANISHED_NAMES.includes(n)) [best, most] = [n, c]
  return best
}
