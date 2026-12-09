import { expect, test } from 'vitest'
import { describeUserAgent, securityReport, SECURITY_DEFAULTS } from '../src/metrics/security'
import { parseExport } from '../src/parse/export'
import { readJsonEntries } from '../src/input/readZip'
import { asFile, makeExport, makeExportZip, type ExportOpts } from './fixtures/build'

// UA는 실제 형식만 본뜬 지어낸 값이다.
const UA = {
  iosApp: 'Instagram 312.0.0.0.10 (iPhone14,5; iOS 17_4; ko_KR; ko; scale=3.00; 1170x2532; 000000000) AppleWebKit/420+',
  androidApp: 'Instagram 312.0.0.0.10 Android (33/13; 420dpi; 1080x2400; samsung; SM-X000N; x0; qcom; ko_KR; 000000000)',
  threadsIos: 'Barcelona 289.0.0.0.10 (iPhone15,2; iOS 17_2; ko_KR; ko; scale=3.00; 1179x2556; 000000000)',
  macChrome: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  winEdge: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 Edg/120.0.0.0',
  winWhale: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/118.0.0.0 Whale/3.23.0.0 Safari/537.36',
  iphoneSafari: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1',
  iphoneChrome: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/120.0.0.0 Mobile/15E148 Safari/604.1',
  androidSamsung: 'Mozilla/5.0 (Linux; Android 13; SM-X000N) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/23.0 Chrome/115.0.0.0 Mobile Safari/537.36',
}

test('UA 요약: 기기 · 앱 또는 브라우저 (OS 버전은 그룹이 갈라지지 않게 뺀다)', () => {
  expect(describeUserAgent(UA.iosApp)).toBe('iPhone · Instagram 앱')
  expect(describeUserAgent(UA.androidApp)).toBe('Android · Instagram 앱')
  expect(describeUserAgent(UA.threadsIos)).toBe('iPhone · Threads 앱')
  expect(describeUserAgent(UA.macChrome)).toBe('Mac · Chrome')
  expect(describeUserAgent(UA.winEdge)).toBe('Windows · Edge')
  expect(describeUserAgent(UA.winWhale)).toBe('Windows · Whale')
  expect(describeUserAgent(UA.iphoneSafari)).toBe('iPhone · Safari')
  expect(describeUserAgent(UA.iphoneChrome)).toBe('iPhone · Chrome')
  expect(describeUserAgent(UA.androidSamsung)).toBe('Android · 삼성 인터넷')
  expect(describeUserAgent('')).toBe('알 수 없는 기기')
  expect(describeUserAgent('curl/8.0')).toBe('알 수 없는 기기')
})

const T0 = 1_700_000_000 // 2023-11-14, 지어낸 기준 시각(초)
const DAY = 86_400
const SECURITY: ExportOpts = {
  logins: [
    { ts: T0, ip: '203.0.113.5', ua: UA.iosApp },
    { kind: 'logout', ts: T0 + 60, ip: '203.0.113.5', ua: UA.iosApp },
  ],
  statusChanges: [{ ts: T0 + 10, type: 'inactivate' }, { ts: T0 + 20, type: 'reactivate' }],
  privacyChanges: [{ ts: T0 + 30, title: '비공개로 전환함' }],
  profileChanges: [{ ts: T0 + 40, field: 'Username', from: 'old.name', to: 'new.name' }],
  profileActivity: [{ ts: T0 + 50, type: '프로필 변경됨', detail: { 유형: 'password', '새 값': '', '이전 값': '' } }],
}

for (const lang of ['ko', 'en'] as const)
  test(`보안 파일 파싱: ${lang} 키`, () => {
    const d = parseExport(makeExport({ ...SECURITY, securityLang: lang }))
    expect(d.logins).toEqual([
      { kind: 'login', ts: T0, ip: '203.0.113.5', userAgent: UA.iosApp },
      { kind: 'logout', ts: T0 + 60, ip: '203.0.113.5', userAgent: UA.iosApp },
    ])
    expect(d.status).toEqual([{ ts: T0 + 10, type: 'inactivate' }, { ts: T0 + 20, type: 'reactivate' }])
    expect(d.privacy).toEqual([{ ts: T0 + 30, title: '비공개로 전환함' }])
    expect(d.profileChanges).toEqual([{ ts: T0 + 40, field: 'Username', from: 'old.name', to: 'new.name' }])
    expect(d.activity).toHaveLength(1)
    expect(d.activity![0].ts).toBe(T0 + 50)
    expect(Object.values(d.activity![0].fields)).toContain('password')
    expect(d.exportedAt).toBe((T0 + 60) * 1000)
  })

test('보안 파일이 없으면 null', () => {
  const d = parseExport(makeExport())
  expect([d.logins, d.status, d.privacy, d.profileChanges, d.activity]).toEqual([null, null, null, null, null])
})

test('ZIP에서 깨진 한글 라벨까지 복원해 보안 기록을 읽는다', async () => {
  const { json } = await readJsonEntries(asFile(makeExportZip({ ...SECURITY, securityLang: 'ko' })))
  const d = parseExport(json)
  expect(d.logins).toHaveLength(2)
  expect(d.privacy?.[0].title).toBe('비공개로 전환함')
})

test('로그인 기록이 없으면 보고서는 null', () => {
  expect(securityReport(parseExport(makeExport()))).toBeNull()
})

test('비슷한 기기는 한 기기 그룹, 드문 기기는 맨 앞에 rare로', () => {
  const iosOther = UA.iosApp.replace('iOS 17_4', 'iOS 18_1').replace('iPhone14,5', 'iPhone16,1')
  const logins = [
    ...Array.from({ length: 10 }, (_, i) => ({ ts: T0 + i * DAY, ip: '203.0.113.5', ua: i % 2 ? UA.iosApp : iosOther })),
    { ts: T0 + 3 * DAY + 100, ip: '198.51.100.7', ua: UA.winEdge },
  ]
  const r = securityReport(parseExport(makeExport({ logins })))!
  expect(r.devices.map((g) => [g.device, g.days, g.rare])).toEqual([
    ['Windows · Edge', 1, true],
    ['iPhone · Instagram 앱', 10, false],
  ])
  expect(r.devices[0].ips).toEqual(['198.51.100.7'])
  expect(r.rareIps).toEqual(['198.51.100.7'])
  expect(r.events[0].ts).toBe(T0 + 9 * DAY) // 시간 내림차순
  expect(SECURITY_DEFAULTS.rareMaxDays).toBe(1)
})

test('기본 기준: 하루만 나타난 기기 그룹만 드물다. 이틀 나타나면 드물지 않다', () => {
  const logins = [
    { ts: T0, ip: '203.0.113.5', ua: UA.iosApp },
    { ts: T0 + 5 * DAY, ip: '203.0.113.6', ua: UA.iosApp },
    { ts: T0 + 3 * DAY, ip: '198.51.100.7', ua: UA.winEdge },
  ]
  const r = securityReport(parseExport(makeExport({ logins })))!
  expect(r.devices.map((g) => [g.device, g.days, g.rare])).toEqual([
    ['Windows · Edge', 1, true],
    ['iPhone · Instagram 앱', 2, false],
  ])
  expect(r.rareIps).toEqual(['198.51.100.7'])
})

test('드문 IP는 같은 대역(IPv4 앞 두 자리)이 나타난 날짜 수로 판정한다', () => {
  // 이동통신 IP는 매번 바뀌어 IP 하나만 보면 거의 모두 드물어진다
  const logins = Array.from({ length: 5 }, (_, i) => ({ ts: T0 + i * DAY, ip: `203.0.113.${i}`, ua: UA.iosApp }))
  logins.push({ ts: T0, ip: '2001:db8:1:2::1', ua: UA.iosApp })
  const r = securityReport(parseExport(makeExport({ logins })))!
  expect(r.rareIps).toEqual(['2001:db8:1:2::1'])
})

test('로그인 시간대 표: 요일(월~일) × 시간대(0·6·12·18시부터 6시간), 로그인만 센다', () => {
  const at = (y: number, mo: number, day: number, hour: number) => new Date(y, mo, day, hour).getTime() / 1000
  const logins = [
    { ts: at(2024, 0, 1, 3), ip: '203.0.113.5', ua: UA.iosApp }, // 월 새벽
    { ts: at(2024, 0, 1, 4), ip: '203.0.113.5', ua: UA.iosApp }, // 월 새벽
    { ts: at(2024, 0, 7, 23), ip: '203.0.113.5', ua: UA.iosApp }, // 일 저녁
    { kind: 'logout' as const, ts: at(2024, 0, 2, 13), ip: '203.0.113.5', ua: UA.iosApp },
  ]
  const r = securityReport(parseExport(makeExport({ logins })))!
  expect(r.hours).toHaveLength(7)
  expect(r.hours[0]).toEqual([2, 0, 0, 0])
  expect(r.hours[6]).toEqual([0, 0, 0, 1])
  expect(r.hours.flat().reduce((a, b) => a + b)).toBe(3)
})

test('계정 변경 이력: 비활성화·재활성화 이름, 비밀번호 변경은 계정 활동에서 가져오고 값은 숨긴다', () => {
  const r = securityReport(parseExport(makeExport({ ...SECURITY, securityLang: 'en' })))!
  expect(r.status.map((s) => s.type)).toEqual(['재활성화', '비활성화']) // 시간 내림차순
  expect(r.privacy).toEqual([{ ts: T0 + 30, title: '비공개로 전환함' }])
  expect(r.profileChanges).toEqual([
    { ts: T0 + 50, field: '비밀번호', from: '', to: '' },
    { ts: T0 + 40, field: '아이디', from: 'old.name', to: 'new.name' },
  ])
})
