import type { ExportData, FollowEntry } from './types'
import type { Message, Thread } from './types'
import type { ActivityRow, LoginEvent } from './types'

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
    apply: (d, v) => (d.followers = (d.followers ?? []).concat(followEntries(v, (_e, s) => s.value))),
  },
  {
    file: /^following\.json$/,
    key: 'relationships_following',
    apply: (d, v) => (d.following = (d.following ?? []).concat(followEntries(v, (e, s) => e.title || s.value))),
  },
  {
    file: /^personal_information\.json$/,
    key: 'profile_user',
    apply: (d, v) => {
      const m = obj(arr(v)[0]).string_map_data
      d.me = { username: str(obj(obj(m).Username).value), name: str(obj(obj(m).Name).value) }
    },
  },
  // 보안 (#17). 키가 내보내기 언어로 현지화될 수 있어 한국어·영어 키를 모두 본다. 한국어 내보내기 실데이터는 영어 키였고, 한국어 키는 가정이다.
  {
    file: /^login_activity\.json$/,
    key: 'account_history_login_history',
    apply: (d, v) => (d.logins = (d.logins ?? []).concat(loginEvents(v, 'login'))),
  },
  {
    file: /^logout_activity\.json$/,
    key: 'account_history_logout_history',
    apply: (d, v) => (d.logins = (d.logins ?? []).concat(loginEvents(v, 'logout'))),
  },
  {
    file: /^profile_status_changes\.json$/,
    key: 'account_history_account_active_status_changes',
    apply: (d, v) =>
      (d.status = (d.status ?? []).concat(
        arr(v).map((x) => {
          const m = obj(obj(x).string_map_data)
          return { ts: sec(pick(m, K.time).timestamp), type: str(pick(m, K.activation).value) } // inactivate | reactivate
        }),
      )),
  },
  {
    file: /^profile_privacy_changes\.json$/,
    key: 'account_history_account_privacy_history',
    apply: (d, v) =>
      (d.privacy = (d.privacy ?? []).concat(arr(v).map((x) => ({ ts: sec(obj(arr(obj(x).string_list_data)[0]).timestamp), title: str(obj(x).title) })))),
  },
  {
    file: /^profile_changes\.json$/,
    key: 'profile_profile_change',
    apply: (d, v) =>
      (d.profileChanges = (d.profileChanges ?? []).concat(
        arr(v).map((x) => {
          const m = obj(obj(x).string_map_data)
          const val = (keys: string[]) => str(pick(m, keys).value)
          return { ts: sec(pick(m, K.changeDate).timestamp), field: val(K.changed), from: val(K.previous), to: val(K.next) }
        }),
      )),
  },
  {
    file: /^profile_activity\.json$/,
    apply: (d, v) => (d.activity = (d.activity ?? []).concat(arr(v).map(activityRow))),
  },
  // 공식 인사이트 (#18). 한국어 키는 실데이터 확인, 영어 키는 가정.
  {
    file: /^profiles_reached\.json$/,
    key: 'organic_insights_reach',
    apply: (d, v) => addInsights(d, v, { profileVisits: IK.visits }),
  },
  {
    file: /^audience_insights\.json$/,
    key: 'organic_insights_audience',
    apply: (d, v) => addInsights(d, v, { follows: IK.follows, unfollows: IK.unfollows }),
  },
]

const baseName = (path: string) => path.slice(path.lastIndexOf('/') + 1)
// 이름(collectNames)을 모으는 파일. 실데이터에서 이름이 든 곳.
const NAME_FILES = /(^|\/)followers_and_following\/|(^|\/)(suggested_profiles_viewed|profiles_you're_not_interested_in)\.json$/
const COMPARE_FILES = /^(followers_\d+|following|personal_information)\.json$/

/** 분석에 쓰는 JSON 경로인지. 나머지(좋아요·스토리 조회 같은 큰 파일)는 ZIP에서 풀지 않는다. */
export const wanted = (path: string): boolean =>
  PARSERS.some((p) => p.file.test(baseName(path))) || DM_PATH.test(path) || NAME_FILES.test(path)

/** 이전 ZIP 비교(스냅샷)에 쓰는 JSON 경로: 팔로우, 내 정보, DM. */
export const wantedForCompare = (path: string): boolean => COMPARE_FILES.test(baseName(path)) || DM_PATH.test(path)

/**
 * readJsonEntries가 꺼낸 JSON 묶음(경로 → 값)을 ExportData 하나로 정규화한다.
 * meta는 readInputs가 돌려준 묶음(JsonBundle)을 그대로 넘기면 된다: 내보낸 시각과 낱개 대화 파일 여부.
 */
export function parseExport(json: Map<string, unknown>, meta: { fileAt?: number; looseMessages?: boolean } = {}): ExportData {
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
    names: null,
    exportedAt: 0,
    exportedFileAt: meta.fileAt && meta.fileAt > 0 && meta.fileAt < MAX_MS ? meta.fileAt : 0,
    dmSkippedLoose: !!meta.looseMessages,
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
  d.names = collectNames(json)
  // DM은 한 대화의 여러 파일을 함께 봐야 해서 PARSERS(파일 하나씩)가 아니라 경로 전체로 읽는다.
  d.threads = parseThreads(json)
  if (d.threads) d.me.name = dmSelf(d.threads, d.me)
  const times = [...(d.followers ?? []), ...(d.following ?? [])].map((f) => f.since * 1000)
  for (const t of d.threads ?? []) for (const m of t.messages) times.push(m.ts)
  for (const e of [...(d.logins ?? []), ...(d.status ?? []), ...(d.privacy ?? []), ...(d.profileChanges ?? []), ...(d.activity ?? [])]) times.push(e.ts * 1000)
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
    return username ? [{ username, since: sec(Number(s.timestamp)) }] : []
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
      if (!(ts > 0 && ts < MAX_MS)) continue // 범위 밖 값은 날짜 계산(월 채우기, toISOString)을 망가뜨린다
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

// ---------- 보안 (#17) ----------

const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0)
/** Date가 다룰 수 있는 가장 큰 ms(±8.64e15). 이 밖의 값은 toISOString이 던지고 월 채우기가 끝나지 않는다. */
const MAX_MS = 8.64e15
/** 초 단위 시각. 0 < 값(ms 환산) < MAX_MS가 아니면 0(날짜 없음)으로 버린다. */
const sec = (v: unknown): number => {
  const n = num(v)
  return n > 0 && n * 1000 < MAX_MS ? n : 0
}

// string_map_data 키 후보: [영어(실데이터 확인), 한국어(가정)]
const K = {
  ip: ['IP Address', 'IP 주소'],
  time: ['Time', '시간'],
  ua: ['User Agent', '사용자 에이전트'],
  activation: ['Activation Type', '활성화 유형'],
  changed: ['Changed', '변경된 항목'],
  previous: ['Previous value', '이전 값'],
  next: ['New value', '새 값'],
  changeDate: ['Change date', '변경 날짜'],
}
/** 후보 키 중 처음 있는 것의 값({value, timestamp}). */
const pick = (m: Obj, keys: string[]): Obj => obj(m[keys.find((k) => k in m) ?? ''])

function loginEvents(list: unknown, kind: LoginEvent['kind']): LoginEvent[] {
  return arr(list).map((x) => {
    const m = obj(obj(x).string_map_data)
    return { kind, ts: sec(pick(m, K.time).timestamp), ip: str(pick(m, K.ip).value), userAgent: str(pick(m, K.ua).value) }
  })
}

/**
 * profile_activity 한 줄. 라벨은 현지화된 그대로 키로 쓴다.
 * 상세 정보처럼 dict로 든 값은 "바깥 라벨 · 안쪽 라벨" 키로 펼친다(바깥 "유형"과 안쪽 "유형"이 겹치기 때문).
 */
function activityRow(x: unknown): ActivityRow {
  const e = obj(x)
  const fields: Record<string, string> = {}
  for (const lv of arr(e.label_values).map(obj)) {
    const label = str(lv.label)
    if (Array.isArray(lv.dict)) for (const sub of lv.dict.map(obj)) fields[`${label} · ${str(sub.label)}`] = str(sub.value)
    else fields[label] = 'value' in lv ? str(lv.value) : sec(lv.timestamp_value) ? new Date(sec(lv.timestamp_value) * 1000).toISOString() : ''
  }
  return { ts: sec(e.timestamp), fields }
}

// ---------- 아이디 → 표시 이름 ----------

const USERNAME_LABELS = ['사용자 이름', 'Username']
const NAME_LABELS = ['이름', 'Name']

/**
 * label_values에 "사용자 이름"과 "이름"이 함께 든 항목을 모은다(친한 친구, 추천 제외, 최근 언팔 등).
 * 실데이터에서 팔로우 목록의 약 1할만 이름이 잡힌다. DM·Threads 파일은 보지 않는다.
 */
function collectNames(json: Map<string, unknown>): Map<string, string> | null {
  const names = new Map<string, string>()
  const walk = (v: unknown): void => {
    if (Array.isArray(v)) return v.forEach(walk)
    if (!v || typeof v !== 'object') return
    const lv = (v as Obj).label_values
    if (Array.isArray(lv)) {
      let username = ''
      let name = ''
      for (const x of lv.map(obj)) {
        if (USERNAME_LABELS.includes(str(x.label))) username = str(x.value)
        else if (NAME_LABELS.includes(str(x.label))) name = str(x.value)
      }
      if (username && name && !names.has(username)) names.set(username, name)
    }
    Object.values(v).forEach(walk)
  }
  for (const [path, value] of json) {
    const p = `/${path}`
    if (p.includes('/threads/') || p.includes('/messages/')) continue
    walk(value)
  }
  return names.size ? names : null
}

// ---------- 공식 인사이트 (#18) ----------

// string_map_data 키 후보(소문자로 비교): [한국어(실데이터 확인), 영어(가정)]
const IK = {
  period: ['기간', 'date range'],
  visits: ['프로필 방문', 'profile visits'],
  follows: ['팔로우', 'follows'],
  unfollows: ['팔로우 취소', 'unfollows'],
}

/** 숫자 문자열("63", "1,234")을 정수로. 숫자가 아니면 undefined. */
function countValue(v: unknown): number | undefined {
  const s = typeof v === 'number' ? String(v) : str(v).replace(/[,\s]/g, '')
  return /^\d+$/.test(s) ? Number(s) : undefined
}

/** 인사이트 파일 하나(organic_insights_*[0].string_map_data)에서 fields에 적힌 숫자와 기간을 d.insights에 더한다. */
function addInsights(d: ExportData, list: unknown, fields: { [F in 'profileVisits' | 'follows' | 'unfollows']?: string[] }): void {
  const m = obj(obj(arr(list)[0]).string_map_data)
  const get = (keys: string[]): unknown => obj(m[Object.keys(m).find((k) => keys.includes(k.toLowerCase())) ?? '']).value
  const ins = (d.insights ??= {})
  const period = str(get(IK.period))
  if (period && !ins.period) ins.period = period
  for (const [f, keys] of Object.entries(fields) as [keyof typeof fields, string[]][]) {
    const n = countValue(get(keys))
    if (n !== undefined) ins[f] = n
  }
}
