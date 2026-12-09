// 보안 점검 지표. 순수 함수만 둔다. IP로 위치를 조회하지 않는다(네트워크 요청 0건).
import { L } from '../i18n'
import type { ExportData, LoginEvent, PrivacyEvent, ProfileChange, StatusEvent } from '../parse/types'

/** 판정 기준. 화면에 그대로 표기한다. 근거는 docs/calibration.md(#21). */
export const SECURITY_DEFAULTS = {
  /** 기기 그룹(또는 IP 대역)이 나타난 서로 다른 날짜 수가 이 값 이하면 드문 기기(드문 IP)다. */
  rareMaxDays: 1, // 2이면 로그인 기록이 적은 계정에서 기기 그룹 7개 중 4개가 드물어졌다(실데이터)
}

/** 시간대 표의 열: 6시간씩 4칸. 행은 월~일. 언어가 바뀌면 다시 그리므로 그릴 때 부른다. */
export const hourBands = (): string[] => [
  L('새벽 0–6시', 'Night 0–6'),
  L('오전 6–12시', 'Morning 6–12'),
  L('오후 12–18시', 'Afternoon 12–18'),
  L('저녁 18–24시', 'Evening 18–24'),
]
export const weekdays = (): string[] =>
  L('월 화 수 목 금 토 일', 'Mon Tue Wed Thu Fri Sat Sun').split(' ')

// 앞에 있는 것이 먼저 맞는다. Edge·Whale·삼성 인터넷 UA에도 "Chrome/"이 들어 있어 Chrome보다 앞에 둔다.
const DEVICES: [RegExp, string][] = [
  [/iPhone/, 'iPhone'],
  [/iPad/, 'iPad'],
  [/Android/, 'Android'],
  [/Windows/, 'Windows'],
  [/Macintosh|Mac OS X/, 'Mac'],
  [/CrOS/, 'Chromebook'],
  [/Linux/, 'Linux'],
]
// [UA 패턴, 한국어, 영어]
const CLIENTS: [RegExp, string, string][] = [
  [/^Instagram /, 'Instagram 앱', 'Instagram app'],
  [/^Barcelona /, 'Threads 앱', 'Threads app'], // Threads 앱의 UA 이름
  [/FBAN|FBAV/, 'Facebook 앱', 'Facebook app'],
  [/NAVER/, '네이버 앱', 'NAVER app'],
  [/KAKAOTALK/, '카카오톡', 'KakaoTalk'],
  [/Edg(e|A|iOS)?\//, 'Edge', 'Edge'],
  [/Whale\//, 'Whale', 'Whale'],
  [/SamsungBrowser\//, '삼성 인터넷', 'Samsung Internet'],
  [/Firefox\/|FxiOS\//, 'Firefox', 'Firefox'],
  [/CriOS\/|Chrome\//, 'Chrome', 'Chrome'],
  [/Safari\//, 'Safari', 'Safari'],
]

/** User Agent를 "기기 · 앱 또는 브라우저"로 줄인다. OS 버전은 빼서 업데이트해도 같은 기기 그룹에 묶이게 한다. */
export function describeUserAgent(ua: string): string {
  const client = CLIENTS.find(([re]) => re.test(ua))
  const parts = [DEVICES.find(([re]) => re.test(ua))?.[1], client && L(client[1], client[2])].filter(Boolean)
  return parts.length ? parts.join(' · ') : L('알 수 없는 기기', 'Unknown device')
}

export interface DeviceGroup {
  device: string
  ips: string[]
  count: number
  days: number
  first: number // 초
  last: number // 초
  rare: boolean
}

export interface SecurityReport {
  devices: DeviceGroup[] // 드문 것 먼저, 그다음 last 내림차순
  events: LoginEvent[] // 시간 내림차순
  rareIps: string[] // 드문 대역에 속한 IP
  hours: number[][] // [요일 월~일][hourBands()], 로그인만, 이 브라우저의 시간대 기준
  status: StatusEvent[] // type은 "비활성화"·"재활성화"로 바꿔 둔다
  privacy: PrivacyEvent[]
  profileChanges: ProfileChange[] // field는 화면용 이름. 비밀번호·이메일 변경은 계정 활동에서 가져오고 값은 비운다
}

// 변경 항목 이름. profile_changes.json의 값과 profile_activity 상세 정보의 코드(언어와 무관)를 모두 받는다.
const fieldNames = (): Record<string, string> => ({
  Username: L('아이디', 'Username'),
  username: L('아이디', 'Username'),
  'Profile Name': L('이름', 'Name'),
  name: L('이름', 'Name'),
  'Profile Bio Text': L('소개', 'Bio'),
  biography: L('소개', 'Bio'),
  'Profile Bio Link': L('소개 링크', 'Bio link'),
  external_url: L('소개 링크', 'Bio link'),
  'Multiple links': L('링크', 'Links'),
  password: L('비밀번호', 'Password'),
  email: L('이메일', 'Email'),
  phone_number: L('전화번호', 'Phone number'),
})
// profile_changes.json에는 없어 계정 활동에서 가져오는 항목. 값(이메일 주소 등)은 화면에 내지 않는다.
const FROM_ACTIVITY = new Set(['password', 'email', 'phone_number'])

const localDay = (ts: number): string => new Date(ts * 1000).toDateString()
const byTsDesc = <T extends { ts: number }>(a: T, b: T): number => b.ts - a.ts
/** IP 대역: IPv4 앞 두 자리, IPv6 앞 두 묶음. 이동통신 IP는 접속마다 바뀌어 IP 하나로는 거의 모두 드물어진다. */
const ipNetwork = (ip: string): string => (ip.includes(':') ? ip.split(':').slice(0, 2).join(':') : ip.split('.').slice(0, 2).join('.'))

function statusName(type: string): string {
  if (/^(in|de)activ|비활성/i.test(type)) return L('비활성화', 'Deactivated')
  if (/activ|활성/i.test(type)) return L('재활성화', 'Reactivated')
  return type
}

export function securityReport(d: ExportData, opts: { rareMaxDays?: number } = {}): SecurityReport | null {
  if (d.logins === null) return null
  const rareMaxDays = opts.rareMaxDays ?? SECURITY_DEFAULTS.rareMaxDays
  const events = [...d.logins].sort(byTsDesc)

  const groups = new Map<string, { ips: Set<string>; days: Set<string>; count: number; first: number; last: number }>()
  const networks = new Map<string, Set<string>>()
  const hours = weekdays().map(() => hourBands().map(() => 0))
  for (const e of events) {
    const name = describeUserAgent(e.userAgent)
    const g = groups.get(name) ?? { ips: new Set<string>(), days: new Set<string>(), count: 0, first: e.ts, last: e.ts }
    groups.set(name, g)
    g.days.add(localDay(e.ts))
    g.count++
    g.first = Math.min(g.first, e.ts)
    g.last = Math.max(g.last, e.ts)
    if (e.ip) {
      g.ips.add(e.ip)
      networks.set(ipNetwork(e.ip), (networks.get(ipNetwork(e.ip)) ?? new Set<string>()).add(localDay(e.ts)))
    }
    if (e.kind === 'login') {
      const t = new Date(e.ts * 1000)
      hours[(t.getDay() + 6) % 7][Math.floor(t.getHours() / 6)]++
    }
  }
  const devices: DeviceGroup[] = [...groups].map(([device, g]) => ({
    device,
    ips: [...g.ips],
    count: g.count,
    days: g.days.size,
    first: g.first,
    last: g.last,
    rare: g.days.size <= rareMaxDays,
  }))
  devices.sort((a, b) => Number(b.rare) - Number(a.rare) || b.last - a.last)
  const rareIps = [...new Set(events.map((e) => e.ip))].filter((ip) => ip && networks.get(ipNetwork(ip))!.size <= rareMaxDays)

  // 상세 정보 코드는 언어와 무관한 값(password 등)이라 라벨 대신 값으로 찾는다.
  const FIELD_NAMES = fieldNames()
  const fromActivity = (d.activity ?? []).flatMap((row) => {
    const code = Object.entries(row.fields).find(([k, v]) => k.includes(' · ') && FROM_ACTIVITY.has(v))?.[1]
    return code ? [{ ts: row.ts, field: FIELD_NAMES[code], from: '', to: '' }] : []
  })
  const profileChanges = [...(d.profileChanges ?? []).map((c) => ({ ...c, field: FIELD_NAMES[c.field] ?? c.field })), ...fromActivity].sort(byTsDesc)

  return {
    devices,
    events,
    rareIps,
    hours,
    status: (d.status ?? []).map((s) => ({ ts: s.ts, type: statusName(s.type) })).sort(byTsDesc),
    privacy: [...(d.privacy ?? [])].sort(byTsDesc),
    profileChanges,
  }
}
