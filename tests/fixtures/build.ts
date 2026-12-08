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
