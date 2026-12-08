// 파서가 만드는 공용 데이터. 필드가 null이면 "그 파일이 내보내기에 없음"이다.
// #12는 me·followers·following만 채운다. 나머지는 이후 티켓이 export.ts의 PARSERS에 파서를 더해 채운다.

export interface FollowEntry {
  username: string
  since: number // unix 초
}
export interface Message {
  sender: string
  ts: number // ms, 오름차순
  text?: string
}
export interface Thread {
  id: string
  folder: string
  box: 'inbox' | 'message_requests'
  title: string
  participants: string[]
  messages: Message[]
}
export interface Insights {
  period?: string
  profileVisits?: number
  follows?: number
  unfollows?: number
}
export interface LoginEvent {
  kind: 'login' | 'logout'
  ts: number // 초
  ip: string
  userAgent: string
}
export interface StatusEvent { ts: number; type: string }
export interface PrivacyEvent { ts: number; title: string }
export interface ProfileChange { ts: number; field: string; from: string; to: string }
export interface ActivityRow { ts: number; fields: Record<string, string> }

export interface ExportData {
  me: { username: string; name: string } // 없으면 빈 문자열
  followers: FollowEntry[] | null
  following: FollowEntry[] | null
  threads: Thread[] | null // #15
  insights: Insights | null // #18
  logins: LoginEvent[] | null // #17
  status: StatusEvent[] | null // #17
  privacy: PrivacyEvent[] | null // #17
  profileChanges: ProfileChange[] | null // #17
  activity: ActivityRow[] | null // #17
  /** 아이디 → 표시 이름. 팔로워·팔로잉 파일에는 이름이 없어 친한 친구·추천 제외 같은 다른 파일에서 모은다. 없으면 null */
  names: Map<string, string> | null
  exportedAt: number // 파싱한 모든 타임스탬프 중 최댓값, ms. 없으면 0
  /** 내보낸 시각(ms): ZIP 항목 수정 시각의 최댓값, 낱개 파일이면 File.lastModified의 최댓값. 모르면 0. 스냅샷 시각에 쓴다 */
  exportedFileAt: number
  /** 낱개로 올린 대화 파일(message_N.json)을 경로가 없어 읽지 못했다. DM 탭이 "ZIP 그대로 올리기"를 안내한다 */
  dmSkippedLoose: boolean
}
