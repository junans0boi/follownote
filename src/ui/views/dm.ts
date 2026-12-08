import { DM_DEFAULTS, dmStats, groupStats, type DmOptions, type GroupStats, type PartnerStats } from '../../metrics/dm'
import { VANISHED_NAMES } from '../../metrics/vanished'
import type { ExportData } from '../../parse/types'
import { badge, button, emptyState, estimateBadge, fmt, h, list, noDmData, panel, stat, statGrid, viewTitle } from '../components'

export type PartnerOrder = 'total' | 'recent'

/** 표시 이름 검색(대소문자 무시)과 정렬. 메시지 많은 순 또는 최근 대화 순. */
export function pickPartners(items: PartnerStats[], query: string, order: PartnerOrder): PartnerStats[] {
  const q = query.trim().toLowerCase()
  const hits = q ? items.filter((p) => p.partner.toLowerCase().includes(q)) : [...items]
  return hits.sort((a, b) => (order === 'total' ? b.total - a.total || b.last - a.last : b.last - a.last))
}

/** 'YYYY-MM' → 개수를 처음 달부터 마지막 달까지 빈 달 0으로 채워 잇는다. */
export function fillMonths(monthly: Record<string, number>): [string, number][] {
  const keys = Object.keys(monthly).sort()
  if (!keys.length) return []
  const out: [string, number][] = []
  let [y, m] = keys[0].split('-').map(Number)
  const end = keys.at(-1)!
  for (;;) {
    const k = `${y}-${String(m).padStart(2, '0')}`
    out.push([k, monthly[k] ?? 0])
    if (k === end) return out
    if (++m > 12) [y, m] = [y + 1, 1]
  }
}

/** 답장 시간(분)을 읽기 쉬운 말로. */
export function fmtMinutes(min: number | null): string {
  if (min === null) return '데이터 없음'
  if (min < 1) return '1분 미만'
  const total = Math.round(min)
  const hours = Math.floor(total / 60)
  const rest = total % 60
  if (!hours) return `${rest}분`
  return rest ? `${hours}시간 ${rest}분` : `${hours}시간`
}

/** 화면에 보여줄 계산 기준. 값은 DM_DEFAULTS에서 온다. */
export function criteria(o: DmOptions = DM_DEFAULTS): string[] {
  return [
    `대화가 ${o.sessionGapHours}시간 이상 끊기면 새 대화로 봐요. 새 대화의 첫 메시지를 보낸 쪽이 "먼저 말 건" 사람이에요.`,
    `답장 시간은 보낸 사람이 바뀔 때까지 걸린 시간이에요. ${o.replyCapHours}시간 넘게 걸린 답장은 빼고 중앙값을 내요.`,
    driftRule(o),
  ]
}
const driftRule = (o: DmOptions) =>
  `멀어진 사람: 메시지를 ${fmt(o.driftMinMessages)}개 이상 주고받았는데, 내보내기 시점 기준 ${o.driftQuietDays}일 이상 대화가 없는 1:1 상대예요.`

const day = (ms: number): string => (ms ? new Date(ms).toLocaleDateString('ko-KR') : '—')
const monthLabel = (k: string): string => `${k.slice(0, 4)}년 ${Number(k.slice(5))}월`
const pct = (x: number) => `${Math.round(x * 100)}%`
const isVanished = (p: PartnerStats) => VANISHED_NAMES.includes(p.partner)
const VANISHED_REASON = '차단, 계정 삭제, 비활성화 중 무엇인지 구분할 수 없어요'

const SVG_NS = 'http://www.w3.org/2000/svg' // 이름공간 식별자일 뿐 요청을 보내지 않는다
function svg(tag: string, attrs: Record<string, string | number>, ...children: (Node | string)[]): SVGElement {
  const el = document.createElementNS(SVG_NS, tag) as SVGElement
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v))
  el.append(...children)
  return el
}

/** 월별 막대 그래프(인라인 SVG). 같은 내용을 글 요약과 표로도 준다. */
function monthlyChart(monthly: Record<string, number>): HTMLElement {
  const series = fillMonths(monthly)
  const max = Math.max(...series.map(([, c]) => c))
  const [peakMonth] = series.find(([, c]) => c === max)!
  const summary = `${monthLabel(series[0][0])}부터 ${monthLabel(series.at(-1)![0])}까지 ${fmt(series.length)}개월. 가장 많은 달은 ${monthLabel(peakMonth)} ${fmt(max)}개예요.`
  const STEP = 10 // 막대 8 + 틈 2
  const plot = svg(
    'svg',
    { class: 'dm-chart__plot', viewBox: `0 0 ${series.length * STEP} 100`, preserveAspectRatio: 'none', role: 'img', 'aria-label': `월별 메시지 막대 그래프. ${summary}` },
    ...series.map(([k, c], i) => {
      const bh = c ? Math.max((c / max) * 100, 1.5) : 0
      return svg(
        'g',
        {},
        svg('title', {}, `${monthLabel(k)}: ${fmt(c)}개`),
        svg('rect', { class: 'dm-chart__hit', x: i * STEP, y: 0, width: STEP, height: 100 }), // 막대보다 넓은 툴팁 영역
        svg('rect', { class: 'dm-chart__bar', x: i * STEP + 1, y: 100 - bh, width: STEP - 2, height: bh }),
      )
    }),
  )
  return h(
    'figure',
    { class: 'dm-chart' },
    h('figcaption', { class: 'dm-chart__caption' }, h('h4', { class: 'dm-chart__title', text: '월별 메시지' }), h('p', { class: 'muted', text: summary })),
    h('p', { class: 'dm-chart__max', attrs: { 'aria-hidden': 'true' }, text: `최대 ${fmt(max)}개` }),
    plot,
    h(
      'div',
      { class: 'dm-chart__axis', attrs: { 'aria-hidden': 'true' } },
      h('span', { text: monthLabel(series[0][0]) }),
      series.length > 1 ? h('span', { text: monthLabel(series.at(-1)![0]) }) : null,
    ),
    h(
      'details',
      { class: 'dm-chart__table' },
      h('summary', { text: '월별 숫자 표로 보기' }),
      h(
        'table',
        {},
        h('thead', {}, h('tr', {}, h('th', { text: '달', attrs: { scope: 'col' } }), h('th', { text: '메시지', attrs: { scope: 'col' } }))),
        h('tbody', {}, ...series.map(([k, c]) => h('tr', {}, h('th', { text: monthLabel(k), attrs: { scope: 'row' } }), h('td', { text: `${fmt(c)}개` })))),
      ),
    ),
  )
}

/** 상대 이름과 표시(사라진 상대면 추정 배지, 메시지 요청함이면 표시). */
const partnerName = (p: PartnerStats): HTMLElement =>
  h(
    'span',
    { class: 'dm-name' },
    h('span', { class: 'dm-name__text', text: p.partner }),
    isVanished(p) ? estimateBadge(VANISHED_REASON) : null,
    p.box === 'message_requests' ? badge('메시지 요청') : null,
  )

/** DM 관계 탭: 1:1 상대 목록 → 상세(지표 + 월별 그래프), 멀어진 사람, 단체방, 계산 기준. */
export function renderDm(el: HTMLElement, d: ExportData): void {
  if (d.threads === null) return el.replaceChildren(viewTitle('DM 관계'), noDmData())
  const partners = dmStats(d.threads, d.me.name, d.exportedAt)
  const groups = groupStats(d.threads, d.me.name)
  const drifted = partners.filter((p) => p.drifted)
  let query = ''
  let order: PartnerOrder = 'total'
  // 상세에서 돌아올 때 초점을 돌려줄 행
  let back: { p: PartnerStats; where: 'drift' | 'list' } | null = null
  let restore: HTMLElement | null = null

  const rowButton = (p: PartnerStats, where: 'drift' | 'list') => {
    const b = h(
      'button',
      { class: 'dm-row', attrs: { type: 'button' }, on: { click: () => { back = { p, where }; showDetail(p) } } },
      partnerName(p),
      h('span', { class: 'dm-row__meta', text: `메시지 ${fmt(p.total)}개 · 마지막 ${day(p.last)}` }),
    )
    if (back?.p === p && back.where === where) restore = b
    return b
  }
  const rowList = (items: PartnerStats[], label: string, where: 'drift' | 'list', empty: HTMLElement) => {
    const ul = list(items, (p) => rowButton(p, where), { label, empty })
    ul.querySelectorAll('.list__row').forEach((li) => li.classList.add('dm-item'))
    return ul
  }

  function showOverview(): void {
    restore = null
    const search = h('input', {
      class: 'field__input',
      attrs: { id: 'dm-search', type: 'search', autocomplete: 'off', spellcheck: 'false', placeholder: '예: 민지' },
      on: { input: () => { query = search.value; draw() } },
    })
    search.value = query
    const sort = h(
      'select',
      { class: 'field__input', attrs: { id: 'dm-sort' }, on: { change: () => { order = sort.value as PartnerOrder; draw() } } },
      h('option', { text: '메시지 많은 순', attrs: { value: 'total' } }),
      h('option', { text: '최근 대화 순', attrs: { value: 'recent' } }),
    )
    sort.value = order
    const count = h('p', { class: 'muted', attrs: { 'aria-live': 'polite' } })
    const results = h('div', { class: 'dm-results' })

    function draw(): void {
      const shown = pickPartners(partners, query, order)
      const q = query.trim()
      count.textContent = q ? `${fmt(partners.length)}명 중 ${fmt(shown.length)}명` : `1:1 대화 상대 ${fmt(partners.length)}명`
      const empty = q
        ? emptyState(`"${q}"와 맞는 상대가 없어요`, '표시 이름 일부만 입력해도 찾을 수 있어요.', button('검색 지우기', () => { search.value = query = ''; draw(); search.focus() }))
        : emptyState('1:1 대화가 없어요', '이 내보내기의 DM에는 메시지가 있는 1:1 대화가 없어요.')
      // shortcut: 상대가 수천 명이어도 한 번에 그린다. 느리면 follow.ts처럼 나눠 그린다.
      results.replaceChildren(rowList(shown, '대화 상대 목록', 'list', empty))
    }

    const groupRow = (g: GroupStats) =>
      h(
        'div',
        { class: 'dm-group' },
        h('span', { class: 'dm-name__text', text: g.title || '이름 없는 단체방' }),
        h('span', {
          class: 'dm-row__meta',
          text: `내 메시지 ${fmt(g.mine)} / 전체 ${fmt(g.total)}${g.total ? ` (${pct(g.mine / g.total)})` : ''} · 마지막 ${day(g.last)}`,
        }),
      )

    draw()
    el.replaceChildren(
      viewTitle('DM 관계'),
      h('p', { class: 'muted', text: `1:1 대화 ${fmt(partners.length)}개 · 단체방 ${fmt(groups.length)}개 · 내보내기 시점 ${day(d.exportedAt)}` }),
      h(
        'section',
        { class: 'dm-section', attrs: { 'aria-labelledby': 'dm-drift-title' } },
        h('h3', { class: 'panel__title', text: '멀어진 사람', attrs: { id: 'dm-drift-title' } }),
        h('p', { class: 'muted', text: `${driftRule(DM_DEFAULTS)} 추정이 아니라 데이터에 있는 날짜로 정한 거예요.` }),
        rowList(drifted, '멀어진 사람 목록', 'drift', emptyState('멀어진 사람이 없어요', '예전에 활발했다가 최근 대화가 끊긴 1:1 상대가 없어요.')),
      ),
      h(
        'section',
        { class: 'dm-section', attrs: { 'aria-labelledby': 'dm-list-title' } },
        h('h3', { class: 'panel__title', text: '대화 상대', attrs: { id: 'dm-list-title' } }),
        h('p', { class: 'muted', text: '상대를 고르면 주고받은 패턴과 월별 그래프를 볼 수 있어요.' }),
        h(
          'div',
          { class: 'follow-tools' },
          h('div', { class: 'field' }, h('label', { class: 'field__label', text: '이름 검색', attrs: { for: 'dm-search' } }), search),
          h('div', { class: 'field' }, h('label', { class: 'field__label', text: '정렬', attrs: { for: 'dm-sort' } }), sort),
        ),
        count,
        results,
      ),
      h(
        'section',
        { class: 'dm-section', attrs: { 'aria-labelledby': 'dm-group-title' } },
        h('h3', { class: 'panel__title', text: '단체방', attrs: { id: 'dm-group-title' } }),
        h('p', { class: 'muted', text: '단체방은 사람별로 나누지 않고 내 참여량만 보여줘요.' }),
        list(groups, groupRow, { label: '단체방 목록', empty: emptyState('단체방이 없어요', '이 내보내기에는 3명 이상이 참여한 대화가 없어요.') }),
      ),
      panel(h('h3', { class: 'panel__title', text: '계산 기준' }), h('ul', { class: 'dm-criteria' }, ...criteria().map((c) => h('li', { text: c })))),
    )
    ;(restore as HTMLElement | null)?.focus()
  }

  function showDetail(p: PartnerStats): void {
    const heading = h('h3', { class: 'dm-detail__title', attrs: { tabindex: '-1' } }, partnerName(p))
    const starts = p.initiatedByMe === null ? 0 : Math.round(p.initiatedByMe * p.sessions)
    el.replaceChildren(
      viewTitle('DM 관계'),
      button('← 대화 상대 목록', showOverview, 'quiet'),
      h(
        'article',
        { class: 'dm-detail' },
        heading,
        h('p', { class: 'muted', text: `${day(p.first)} – ${day(p.last)}` }),
        p.drifted ? h('p', { class: 'muted' }, badge('멀어진 사람'), ` ${driftRule(DM_DEFAULTS)}`) : null,
        isVanished(p) ? h('p', { class: 'muted', text: `상대 이름이 "Instagram 사용자"로 바뀐 대화예요. ${VANISHED_REASON}.` }) : null,
        statGrid(
          stat('총 메시지', p.total, `나 ${fmt(p.mine)} / 상대 ${fmt(p.theirs)}`),
          stat('내가 먼저 말 건 비율', p.initiatedByMe === null ? null : pct(p.initiatedByMe), `대화 ${fmt(p.sessions)}번 중 ${fmt(starts)}번`),
          stat('내 답장 중앙값', p.myReplyMin === null ? null : fmtMinutes(p.myReplyMin)),
          stat('상대 답장 중앙값', p.theirReplyMin === null ? null : fmtMinutes(p.theirReplyMin)),
          stat('마지막 대화', day(p.last)),
        ),
        monthlyChart(p.monthly),
        h('ul', { class: 'dm-criteria muted' }, ...criteria().slice(0, 2).map((c) => h('li', { text: c }))),
      ),
    )
    heading.focus()
  }

  showOverview()
}
