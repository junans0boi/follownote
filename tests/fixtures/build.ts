// 내보내기 fixture 생성기. 키 구조와 경로만 실제 내보내기를 본뜨고 값은 모두 지어낸 것이다.
import { zipSync, strToU8 } from 'fflate'

/** 실제 내보내기처럼 UTF-8 바이트를 Latin-1 코드포인트로 넣는다. */
export const mojibake = (s: string): string => String.fromCharCode(...new TextEncoder().encode(s))

/** 브라우저의 File.stream()처럼 64KB 조각으로 나오게 파트를 나눠 File을 만든다. */
export function asFile(bytes: Uint8Array, name = 'export.zip'): File {
  const parts: Uint8Array<ArrayBuffer>[] = []
  for (let i = 0; i < bytes.length; i += 65536) parts.push(bytes.slice(i, i + 65536))
  return new File(parts, name)
}

export const PATHS = {
  followers: (n: number) => `connections/followers_and_following/followers_${n}.json`,
  following: 'connections/followers_and_following/following.json',
  personal: 'personal_information/personal_information/personal_information.json',
  threadsFollowers: 'your_instagram_activity/threads/followers.json',
  threadsFollowing: 'your_instagram_activity/threads/following.json',
  threadsPersonal: 'your_instagram_activity/threads/personal_information.json',
  login: 'security_and_login_information/login_and_profile_creation/login_activity.json',
  logout: 'security_and_login_information/login_and_profile_creation/logout_activity.json',
  profileActivity: 'security_and_login_information/login_and_profile_creation/profile_activity.json',
  statusChanges: 'security_and_login_information/login_and_profile_creation/profile_status_changes.json',
  privacyChanges: 'security_and_login_information/login_and_profile_creation/profile_privacy_changes.json',
  profileChanges: 'personal_information/personal_information/profile_changes.json',
  message: (box: string, folder: string, n: number) => `your_instagram_activity/messages/${box}/${folder}/message_${n}.json`,
}

/** DM 대화 하나. 메시지는 [보낸 사람, 시각(ms), 텍스트?]. 텍스트를 빼면 사진·공유처럼 content가 없는 메시지가 된다. */
export interface DmThreadOpt {
  folder: string // 실데이터처럼 '<표시이름 로마자>_<숫자>'
  box?: 'inbox' | 'message_requests' // 기본 inbox
  participants: string[]
  title?: string // 기본 participants[0]
  messages: [sender: string, ts: number, text?: string][]
  /** 파일별 메시지 수. [2,1]이면 최신 2개가 message_1, 나머지 1개가 message_2. 기본은 파일 하나 */
  split?: number[]
}

export interface ExportOpts {
  username?: string
  name?: string
  /** 파일별로 나뉜 팔로워 아이디. [['a','b'],['c']]면 followers_1.json, followers_2.json */
  followers?: string[][]
  following?: string[]
  /** 빼 버릴 파일 종류 */
  omit?: ('followers' | 'following' | 'personal')[]
  /** Threads 앱의 같은 이름 파일(followers.json 등)도 넣는다. 내용은 Instagram 값과 다르다. */
  threadsApp?: boolean
  /** DM 대화. 없으면 messages 폴더가 없는 내보내기다. */
  dms?: DmThreadOpt[]
  /** 로그인·로그아웃 기록 (ts: 초). 없으면 파일을 넣지 않는다 */
  logins?: { kind?: 'login' | 'logout'; ts: number; ip: string; ua: string }[]
  /** 계정 비활성화(inactivate)·재활성화(reactivate) */
  statusChanges?: { ts: number; type: string }[]
  /** 공개·비공개 전환. title은 내보내기 문구 그대로 */
  privacyChanges?: { ts: number; title: string }[]
  /** profile_changes.json. field는 내보내기 값 그대로(Username, Profile Name…) */
  profileChanges?: { ts: number; field: string; from: string; to: string }[]
  /** profile_activity.json 한 줄. type은 유형 값, detail은 상세 정보(라벨 → 값) */
  profileActivity?: { ts: number; type: string; detail?: Record<string, string> }[]
  /** 보안 파일의 키·라벨 언어. 실데이터(한국어 내보내기)는 login·status·profile_changes 키가 영어였다 */
  securityLang?: 'ko' | 'en'
  /** 공식 인사이트(#18). 값은 내보내기처럼 문자열("1,234"). 키 언어 기본 'ko'(실데이터 확인), 'en'은 가정 */
  insights?: InsightOpts
}

// 보안 파일 키. 'en'은 실데이터에서 확인한 키, 'ko'는 현지화됐을 때를 가정한 키다(profile_activity는 반대로 'ko'가 확인한 값).
const SECURITY_KEYS = {
  en: { ip: 'IP Address', time: 'Time', ua: 'User Agent', activation: 'Activation Type', changed: 'Changed', prev: 'Previous value', next: 'New value', date: 'Change date', type: 'Type', detail: 'Details', lastLogin: 'Last login' },
  ko: { ip: 'IP 주소', time: '시간', ua: '사용자 에이전트', activation: '활성화 유형', changed: '변경된 항목', prev: '이전 값', next: '새 값', date: '변경 날짜', type: '유형', detail: '상세 정보', lastLogin: '마지막 로그인' },
}
const mapValue = (value: string, timestamp = 0) => ({ href: '', value, timestamp })

/** makeExport의 보안 옵션을 파일로 만든다. */
function addSecurity(m: Map<string, unknown>, o: ExportOpts): void {
  const k = SECURITY_KEYS[o.securityLang ?? 'en']
  if (o.logins) {
    const rows = (kind: 'login' | 'logout') =>
      o.logins!.filter((l) => (l.kind ?? 'login') === kind).map((l) => ({
        title: new Date(l.ts * 1000).toISOString(),
        media_map_data: {},
        string_map_data: {
          'Cookie Name': mapValue('fixturecookie'),
          [k.ip]: mapValue(l.ip),
          Port: mapValue('0'),
          'Language Code': mapValue('ko'),
          [k.time]: mapValue('', l.ts),
          [k.ua]: mapValue(l.ua),
        },
      }))
    m.set(PATHS.login, { account_history_login_history: rows('login') })
    m.set(PATHS.logout, { account_history_logout_history: rows('logout') })
  }
  if (o.statusChanges)
    m.set(PATHS.statusChanges, {
      account_history_account_active_status_changes: o.statusChanges.map((s) => ({
        string_map_data: { [k.time]: { timestamp: s.ts }, [k.activation]: { value: s.type } },
      })),
    })
  if (o.privacyChanges)
    m.set(PATHS.privacyChanges, {
      account_history_account_privacy_history: o.privacyChanges.map((p) => ({ title: p.title, string_list_data: [{ timestamp: p.ts }] })),
    })
  if (o.profileChanges)
    m.set(PATHS.profileChanges, {
      profile_profile_change: o.profileChanges.map((c) => ({
        title: 'Profile change',
        media_map_data: {},
        string_map_data: { [k.changed]: mapValue(c.field), [k.prev]: mapValue(c.from), [k.next]: mapValue(c.to), [k.date]: mapValue('', c.ts) },
      })),
    })
  if (o.profileActivity)
    m.set(
      PATHS.profileActivity,
      o.profileActivity.map((a) => ({
        timestamp: a.ts,
        media: [],
        label_values: [
          { label: k.lastLogin, timestamp_value: a.ts },
          { label: k.type, value: a.type },
          { label: k.detail, dict: Object.entries(a.detail ?? {}).map(([label, value]) => ({ label, value })) },
        ],
      })),
    )
}

const DAY = 86_400
const BASE = 1_600_000_000 // 2020-09-13, 지어낸 기준 시각(초)
const href = (u: string) => `https://www.instagram.com/${u}`
const listEntry = (u: string, i: number) => ({
  title: '',
  media_list_data: [],
  string_list_data: [{ href: href(u), value: u, timestamp: BASE + i * DAY }],
})
const profile = (username: string, name: string) => [
  {
    title: '',
    media_map_data: {},
    string_map_data: {
      Username: { href: '', value: username, timestamp: 0 },
      Name: { href: '', value: name, timestamp: 0 },
    },
  },
]

/**
 * readJsonEntries가 돌려주는 것과 같은 Map(경로 → 복원된 JSON)을 만든다. parseExport 테스트에 쓴다.
 */
export function makeExport(opts: ExportOpts = {}): Map<string, unknown> {
  const {
    username = 'fixture.me',
    name = '지어낸 이름',
    followers = [['follower.a', 'follower.b']],
    following = ['following.a'],
    omit = [],
    threadsApp = false,
  } = opts
  const m = new Map<string, unknown>()
  let i = 0
  if (!omit.includes('followers'))
    followers.forEach((file, n) => m.set(PATHS.followers(n + 1), file.map((u) => listEntry(u, i++))))
  if (!omit.includes('following'))
    m.set(PATHS.following, {
      relationships_following: following.map((u) => ({
        title: u,
        string_list_data: [{ href: href(u), timestamp: BASE + i++ * DAY }],
      })),
    })
  if (!omit.includes('personal')) m.set(PATHS.personal, { profile_user: profile(username, name) })
  if (threadsApp) {
    const others = ['threads.only.x', 'threads.only.y', 'threads.only.z']
    m.set(PATHS.threadsFollowers, { text_post_app_text_post_app_followers: others.map(listEntry) })
    m.set(PATHS.threadsFollowing, { text_post_app_text_post_app_following: others.map(listEntry) })
    m.set(PATHS.threadsPersonal, { text_post_app_text_post_app_profile: profile('threads.other', '다른 이름') })
  }
  for (const t of opts.dms ?? []) {
    const box = t.box ?? 'inbox'
    // 실데이터는 파일 안에서도, 파일 사이에서도 최신 메시지가 먼저다.
    const msgs = [...t.messages].sort((a, b) => b[1] - a[1])
    let at = 0
    ;(t.split ?? [msgs.length]).forEach((count, n) => {
      m.set(PATHS.message(box, t.folder, n + 1), {
        participants: t.participants.map((p) => ({ name: p })),
        messages: msgs.slice(at, (at += count)).map(([sender, ts, text]) => ({
          sender_name: sender,
          timestamp_ms: ts,
          ...(text === undefined ? {} : { content: text }),
          is_geoblocked_for_viewer: false,
          is_unsent_image_by_messenger_kid_parent: false,
        })),
        title: t.title ?? t.participants[0],
        is_still_participant: true,
        thread_path: `${box}/${t.folder}`,
        magic_words: [],
      })
    })
  }
  addSecurity(m, opts)
  if (opts.insights) addInsights(m, opts.insights)
  return m
}

/** 같은 내보내기를 실제 파일처럼(문자열 깨짐 포함) ZIP 바이트로 만든다. 사진 항목도 하나 넣는다. */
export function makeExportZip(opts: ExportOpts = {}): Uint8Array {
  const files: Record<string, Uint8Array> = { 'media/posts/202001/photo.jpg': new Uint8Array(2048) }
  for (const [path, v] of makeExport(opts)) files[path] = strToU8(JSON.stringify(breakDeep(v)))
  return zipSync(files, { level: 0 }) // 실데이터 ZIP은 모든 항목이 무압축(stored)이다.
}

function breakDeep(v: unknown): unknown {
  if (typeof v === 'string') return mojibake(v)
  if (Array.isArray(v)) return v.map(breakDeep)
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [mojibake(k), breakDeep(x)]))
  return v
}

// ---------- 공식 인사이트 (#18) ----------

export const INSIGHT_PATHS = {
  reach: 'logged_information/past_instagram_insights/profiles_reached.json',
  audience: 'logged_information/past_instagram_insights/audience_insights.json',
}

/** 값은 내보내기처럼 문자열("1,234"). 빼면 그 키가 없는 파일이 된다. 키 언어 기본 'ko'(실데이터 확인), 'en'은 가정. */
export interface InsightOpts {
  lang?: 'ko' | 'en'
  period?: string
  profileVisits?: string
  follows?: string
  unfollows?: string
}

// 'ko'는 실데이터에서 확인한 키, 'en'은 영어 내보내기를 가정한 키다. 숫자 아닌 키(도달·델타)도 함께 넣어 실제 모양을 본뜬다.
const INSIGHT_KEYS = {
  ko: { period: '기간', reached: '도달한 계정', visits: '프로필 방문', delta: '프로필 방문 델타', followers: '팔로워', follows: '팔로우', unfollows: '팔로우 취소' },
  en: { period: 'Date Range', reached: 'Accounts reached', visits: 'Profile visits', delta: 'Profile visits delta', followers: 'Followers', follows: 'Follows', unfollows: 'Unfollows' },
}

function addInsights(m: Map<string, unknown>, o: InsightOpts): void {
  const k = INSIGHT_KEYS[o.lang ?? 'ko']
  const row = (values: Record<string, string | undefined>) => [
    {
      title: '',
      media_map_data: {},
      string_map_data: Object.fromEntries(Object.entries(values).flatMap(([key, v]) => (v === undefined ? [] : [[key, mapValue(v)]]))),
    },
  ]
  m.set(INSIGHT_PATHS.reach, { organic_insights_reach: row({ [k.period]: o.period, [k.reached]: '5,000', [k.visits]: o.profileVisits, [k.delta]: '+3%' }) })
  m.set(INSIGHT_PATHS.audience, { organic_insights_audience: row({ [k.period]: o.period, [k.followers]: '321', [k.follows]: o.follows, [k.unfollows]: o.unfollows }) })
}
