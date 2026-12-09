import { L } from '../i18n'
import { PARSERS } from '../parse/export'

/**
 * 올린 것이 무엇인지.
 * - instagram-media: JSON 없이 사진·영상만 든 ZIP. 내보내기가 여러 ZIP으로 나뉘었을 때 나머지가 빠진 경우다.
 * - loose-dm: 경로가 있어야 구분되는 대화 파일(message_N.json)만 낱개로 왔다.
 */
export type InputKind = 'instagram-json' | 'instagram-media' | 'instagram-html' | 'loose-dm' | 'facebook' | 'unknown'

/** Facebook 데이터 폴더(경로 첫 마디). 통합 내보내기에서 이 아래 파일은 버린다. */
export const FACEBOOK_TOP = /^(your_)?facebook/i
/** 같은 이름이 대화마다 있어서 경로 없이는 쓸 수 없는 파일. 낱개로 오면 읽지 않는다. */
export const NEEDS_PATH = /^message_\d+\.json$/

const INSTAGRAM_DIR = /(^|\/)(followers_and_following|your_instagram_activity)\//
const MEDIA_TOP = /^(media|your_instagram_activity)\//
const JUNK = /(^|\/)(__MACOSX|\.DS_Store)(\/|$)|\/$/
const base = (path: string) => path.slice(path.lastIndexOf('/') + 1)

/**
 * 파일 경로 목록(ZIP 여러 개면 합친 목록)으로 판별한다. 순서가 곧 우선순위다.
 * Instagram JSON이 하나라도 있으면 Facebook 파일이 섞여 있어도 Instagram 내보내기다.
 */
export function classifyInput(names: string[]): InputKind {
  const files = names.filter((n) => !JUNK.test(n))
  const json = files.filter((n) => /\.json$/i.test(n) && !FACEBOOK_TOP.test(n))
  const loose = (n: string) => !n.includes('/')
  if (json.some((n) => !(loose(n) && NEEDS_PATH.test(n)) && (INSTAGRAM_DIR.test(n) || PARSERS.some((p) => p.file.test(base(n)))))) return 'instagram-json'
  if (json.some((n) => loose(n) && NEEDS_PATH.test(n))) return 'loose-dm'
  const anyJson = files.some((n) => /\.json$/i.test(n))
  if (!anyJson && files.some((n) => /\.html?$/i.test(n))) return 'instagram-html'
  if (files.some((n) => FACEBOOK_TOP.test(n))) return 'facebook'
  if (!anyJson && files.some((n) => MEDIA_TOP.test(n))) return 'instagram-media'
  return 'unknown'
}

// 내보내기의 최상위 폴더 이름(실데이터 확인). 진단에는 이 이름과 Facebook 폴더만 그대로 싣는다.
const KNOWN_TOP = new Set([
  'ads_information',
  'apps_and_websites_off_of_instagram',
  'connections',
  'logged_information',
  'media',
  'personal_information',
  'preferences',
  'security_and_login_information',
  'your_instagram_activity',
])

/**
 * "오류 정보 복사"에 넣는 글. 오류 종류, 최상위 폴더 이름, JSON 개수, 읽지 못한 JSON 수, 브라우저 종류만 담는다.
 * 파일 이름·아이디·이름·본문은 넣지 않는다. 다시 압축한 폴더(instagram-아이디-날짜)는 아이디를 가리고,
 * 알려진 이름이 아닌 폴더(사용자가 지은 이름일 수 있다)는 "기타 N개"로 센다.
 */
export function diagnostics(names: string[], error: string, userAgent: string, skipped = 0): string {
  const all = [...new Set(names.filter((n) => n.includes('/')).map((n) => n.slice(0, n.indexOf('/')).replace(/^(instagram|facebook)-.*/i, '$1-…')))]
  const known = all.filter((t) => KNOWN_TOP.has(t) || FACEBOOK_TOP.test(t) || /^(instagram|facebook)-…$/i.test(t)).sort()
  const other = all.length - known.length
  const tops = [...known, ...(other ? [L(`기타 ${other}개`, `${other} other`)] : [])]
  return [
    `${L('오류 종류', 'Error')}: ${error}`,
    `${L('최상위 폴더', 'Top folders')}: ${tops.join(', ') || L('없음', 'none')}`,
    `${L('JSON 개수', 'JSON files')}: ${names.filter((n) => /\.json$/i.test(n)).length}`,
    ...(skipped ? [`${L('읽지 못한 JSON', 'Unreadable JSON')}: ${skipped}`] : []),
    `${L('브라우저', 'Browser')}: ${browserKind(userAgent)}`,
  ].join('\n')
}

/** User-Agent에서 브라우저와 OS 이름만 고른다. 버전·기기 모델은 버린다. */
export function browserKind(ua: string): string {
  const app =
    [
      [/NAVER\(/, L('NAVER 앱', 'NAVER app')],
      [/KAKAOTALK/i, L('KakaoTalk 앱', 'KakaoTalk app')],
      [/Instagram/, L('Instagram 앱', 'Instagram app')],
      [/FBAN|FBAV/, L('Facebook 앱', 'Facebook app')],
      [/SamsungBrowser/, 'Samsung Internet'],
      [/Edg(e|A|iOS)?\//, 'Edge'],
      [/Firefox|FxiOS/, 'Firefox'],
      [/Whale/, 'Whale'],
      [/Chrome|CriOS/, 'Chrome'],
      [/Safari/, 'Safari'],
    ] as const
  const os =
    [
      [/iPhone|iPad|iPod/, 'iOS'],
      [/Android/, 'Android'],
      [/Mac OS X/, 'macOS'],
      [/Windows/, 'Windows'],
      [/Linux/, 'Linux'],
    ] as const
  const find = (list: readonly (readonly [RegExp, string])[]) => list.find(([re]) => re.test(ua))?.[1] ?? L('알 수 없음', 'unknown')
  return `${find(app)} (${find(os)})`
}
