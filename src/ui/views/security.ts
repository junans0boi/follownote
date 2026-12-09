import { describeUserAgent, HOUR_BANDS, securityReport, SECURITY_DEFAULTS, WEEKDAYS } from '../../metrics/security'
import type { ExportData, LoginEvent } from '../../parse/types'
import { button, emptyState, estimateBadge, h, list, panel, stat, statGrid, viewTitle } from '../components'

const SHOWN = 30 // 긴 목록은 처음에 이만큼만 보여 준다
const when = (ts: number): string =>
  new Date(ts * 1000).toLocaleString('ko-KR', { year: 'numeric', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })
const day = (ts: number): string => new Date(ts * 1000).toLocaleDateString('ko-KR')
const RARE_RULE = SECURITY_DEFAULTS.rareMaxDays === 1 ? '나타난 날이 하루뿐' : `나타난 날이 ${SECURITY_DEFAULTS.rareMaxDays}일 이하`

/** 보안 탭: 기기 그룹(드문 기기 강조), 로그인·로그아웃 기록, 로그인 시간대 표, 계정 변경 이력. IP로 위치를 찾지 않는다. */
export function renderSecurity(el: HTMLElement, d: ExportData): void {
  const r = securityReport(d)
  if (!r) {
    el.replaceChildren(
      viewTitle('보안 점검'),
      emptyState(
        '로그인 기록이 없어요',
        '팔로워·팔로잉만 골라 받으면 로그인 기록이 빠져요. 내보내기를 다시 요청할 때 "사용 가능한 모든 정보"와 전체 기간을 골라 주세요.',
      ),
    )
    return
  }
  const rareDevices = new Set(r.devices.filter((g) => g.rare).map((g) => g.device))
  const rareIps = new Set(r.rareIps)

  const eventRow = (e: LoginEvent) => {
    const device = describeUserAgent(e.userAgent)
    const marks = [rareDevices.has(device) && '드문 기기', rareIps.has(e.ip) && '드문 IP'].filter((x): x is string => !!x)
    return h(
      'div',
      { class: marks.length ? 'sec-row sec-row--rare' : 'sec-row' },
      h('p', { class: 'sec-row__main' }, h('strong', { text: device }), ' ', ...marks.map((m) => h('span', { class: 'sec-mark', text: m })), marks.length ? estimateBadge(`${marks.join('·')}: ${RARE_RULE}`) : null),
      h('p', { class: 'muted', text: `${e.kind === 'login' ? '로그인' : '로그아웃'} · ${when(e.ts)} · IP ${e.ip || '없음'}` }),
    )
  }

  el.replaceChildren(
    viewTitle('보안 점검'),
    h('p', { class: 'muted', text: '내보내기에 든 로그인 기록과 계정 변경 이력이에요. IP로 위치를 찾아보지 않아요.' }),
    statGrid(
      stat('로그인·로그아웃', r.events.length),
      stat('기기 그룹', r.devices.length),
      stat('드문 기기', rareDevices.size, RARE_RULE),
    ),

    section(
      '기기 그룹',
      h(
        'p',
        { class: 'muted' },
        `User Agent를 기기와 앱(또는 브라우저)으로 줄여 같은 이름끼리 묶었어요. 드문 기기는 ${RARE_RULE}인 기기 그룹이에요. 새로 쓴 기기일 수도, 다른 사람이 로그인한 것일 수도 있어 구분할 수 없어요. `,
        estimateBadge('드문 기기 판정'),
      ),
      list(
        r.devices,
        (g) =>
          h(
            'div',
            { class: g.rare ? 'sec-row sec-row--rare' : 'sec-row' },
            h('p', { class: 'sec-row__main' }, h('strong', { text: g.device }), ' ', g.rare ? h('span', { class: 'sec-mark', text: '드문 기기' }) : null, g.rare ? estimateBadge(RARE_RULE) : null),
            h('p', { class: 'muted', text: `${g.count}회 · ${g.days}일 · ${day(g.first)} ~ ${day(g.last)} · IP ${g.ips.length}개` }),
            g.rare && g.ips.length ? h('p', { class: 'muted', text: `IP: ${g.ips.slice(0, 5).join(', ')}${g.ips.length > 5 ? ' 외' : ''}` }) : null,
          ),
        { label: '기기 그룹' },
      ),
    ),

    section(
      '로그인·로그아웃 기록',
      h('p', { class: 'muted', text: `최근 것부터 보여요. 드문 IP는 같은 대역(IP 앞 두 자리)이 ${RARE_RULE}인 IP예요.` }),
      moreList(r.events, eventRow, '로그인·로그아웃 기록', emptyState('기록이 비어 있어요', '내보내기 기간을 "전체 기간"으로 골라 다시 받으면 더 많은 기록이 들어 있어요.')),
    ),

    section('로그인 시간대', h('p', { class: 'muted', text: '요일과 시간대별 로그인 횟수예요. 이 기기의 시간대 기준이에요.' }), hourTable(r.hours)),

    section(
      '계정 비활성화·재활성화',
      moreList(r.status, (s) => h('div', { class: 'sec-row' }, h('strong', { text: s.type }), h('p', { class: 'muted', text: when(s.ts) })), '비활성화·재활성화 이력', emptyState('비활성화·재활성화 기록이 없어요')),
    ),
    section(
      '공개·비공개 전환',
      moreList(r.privacy, (p) => h('div', { class: 'sec-row' }, h('strong', { text: p.title }), h('p', { class: 'muted', text: when(p.ts) })), '공개·비공개 전환 이력', emptyState('공개·비공개 전환 기록이 없어요')),
    ),
    section(
      '프로필·비밀번호·이메일 변경',
      h('p', { class: 'muted', text: '비밀번호·이메일·전화번호는 바뀐 날짜만 보여 주고 값은 보여 주지 않아요.' }),
      moreList(
        r.profileChanges,
        (c) =>
          h(
            'div',
            { class: 'sec-row' },
            h('strong', { text: c.field }),
            c.from || c.to ? h('p', { text: `${c.from || '(비어 있음)'} → ${c.to || '(비어 있음)'}` }) : null,
            h('p', { class: 'muted', text: when(c.ts) }),
          ),
        '계정 변경 이력',
        emptyState('변경 기록이 없어요'),
      ),
    ),
  )
}

function section(title: string, ...children: (Node | null)[]): HTMLElement {
  return panel(h('h2', { class: 'panel__title', text: title }), ...children)
}

/** 처음 SHOWN개만 보이고, 버튼을 누르면 나머지를 뒤에 붙인 뒤 새로 붙은 첫 항목으로 초점을 옮긴다. */
function moreList<T>(items: T[], row: (item: T) => Node, label: string, empty: HTMLElement): HTMLElement {
  const shown = list(items.slice(0, SHOWN), row, { label, empty })
  if (items.length <= SHOWN) return shown
  const more = button(`전체 ${items.length}건 보기`, () => {
    const rest = items.slice(SHOWN).map((it) => h('li', { class: 'list__row' }, row(it)))
    rest[0].tabIndex = -1
    shown.append(...rest)
    more.hidden = true
    rest[0].focus()
  })
  return h('div', { class: 'sec-more' }, shown, more)
}

/** 요일 × 시간대 로그인 횟수 표. 숫자 그대로 읽히는 표라 그림 설명이 따로 필요 없다. */
function hourTable(hours: number[][]): HTMLElement {
  const max = Math.max(...hours.flat())
  if (max === 0) return emptyState('로그인 기록이 없어요')
  return h(
    'div',
    // 좁은 화면에서 표 안에서만 가로로 넘긴다. 키보드로도 넘길 수 있게 초점을 받는다
    { class: 'sec-table-wrap', attrs: { tabindex: '0', role: 'region', 'aria-label': '요일별·시간대별 로그인 횟수 표' } },
    h(
      'table',
      { class: 'sec-table' },
      h('caption', { class: 'sr-only', text: '요일별·시간대별 로그인 횟수' }),
      h('thead', {}, h('tr', {}, h('th', { text: '요일', attrs: { scope: 'col' } }), ...HOUR_BANDS.map((b) => h('th', { text: b, attrs: { scope: 'col' } })))),
      h(
        'tbody',
        {},
        ...hours.map((row, i) =>
          h('tr', {}, h('th', { text: WEEKDAYS[i], attrs: { scope: 'row' } }), ...row.map((n) => (n === max ? h('td', { class: 'sec-table__max' }, String(n), h('span', { class: 'sr-only', text: ' (가장 많음)' })) : h('td', { text: String(n) })))),
        ),
      ),
    ),
  )
}
