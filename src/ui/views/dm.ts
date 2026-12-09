import { L, locale, plural } from '../../i18n'
import { DM_DEFAULTS, dmStats, groupStats, type DmOptions, type GroupStats, type PartnerStats } from '../../metrics/dm'
import { VANISHED_NAMES } from '../../metrics/vanished'
import type { ExportData } from '../../parse/types'
import { announcer, badge, button, emptyState, estimateBadge, fmt, h, list, noDmData, panel, stat, statGrid, viewTitle } from '../components'
import { subHash } from '../shell'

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
  // 방어: 이상한 키나 범위 밖 날짜로 끝 달에 닿지 못해도 100년(1200달)에서 멈춘다.
  while (out.length < 1200) {
    const k = `${y}-${String(m).padStart(2, '0')}`
    out.push([k, monthly[k] ?? 0])
    if (k === end) break
    if (++m > 12) [y, m] = [y + 1, 1]
  }
  return out
}

/** 답장 시간(분)을 읽기 쉬운 말로. */
export function fmtMinutes(min: number | null): string {
  if (min === null) return L('데이터 없음', 'No data')
  if (min < 1) return L('1분 미만', 'Under 1 min')
  const total = Math.round(min)
  const hours = Math.floor(total / 60)
  const rest = total % 60
  if (!hours) return L(`${rest}분`, `${rest} min`)
  return rest ? L(`${hours}시간 ${rest}분`, `${hours} hr ${rest} min`) : L(`${hours}시간`, `${hours} hr`)
}

/** 화면에 보여줄 계산 기준. 값은 DM_DEFAULTS에서 온다. */
export function criteria(o: DmOptions = DM_DEFAULTS): string[] {
  return [
    L(
      `대화가 ${o.sessionGapHours}시간 이상 끊기면 새 대화로 봐요. 새 대화의 첫 메시지를 보낸 쪽이 "먼저 말 건" 사람이에요.`,
      `A gap of ${o.sessionGapHours} hours or more starts a new conversation. Whoever sends its first message "started" it.`,
    ),
    L(
      `답장 시간은 보낸 사람이 바뀔 때까지 걸린 시간이에요. ${o.replyCapHours}시간 넘게 걸린 답장은 빼고 중앙값을 내요.`,
      `Reply time is how long it takes for the other side to answer. Replies that took over ${o.replyCapHours} hours are left out of the median.`,
    ),
    driftRule(o),
  ]
}
const driftRule = (o: DmOptions) =>
  L(
    `멀어진 사람: 메시지를 ${fmt(o.driftMinMessages)}개 이상 주고받았는데, 내보내기 시점 기준 ${o.driftQuietDays}일 이상 대화가 없는 1:1 상대예요.`,
    `Drifted apart: one-on-one chats with ${fmt(o.driftMinMessages)} or more messages but none in the ${o.driftQuietDays} days before the export.`,
  )

const day = (ms: number): string => (ms ? new Date(ms).toLocaleDateString(locale()) : '—')
const monthLabel = (k: string): string =>
  L(`${k.slice(0, 4)}년 ${Number(k.slice(5))}월`, new Date(Number(k.slice(0, 4)), Number(k.slice(5)) - 1).toLocaleDateString('en-US', { month: 'short', year: 'numeric' }))
const pct = (x: number) => `${Math.round(x * 100)}%`
const isVanished = (p: PartnerStats) => VANISHED_NAMES.includes(p.partner)
const vanishedReason = () => L('차단, 계정 삭제, 비활성화 중 무엇인지 구분할 수 없어요', "Can't tell whether you were blocked or the account was deleted or deactivated")
const driftReason = () => L('대화가 끊긴 날짜로만 판단해요. 왜 끊겼는지는 알 수 없어요', "Based only on when the chat stopped. It can't tell why")

/** 날짜·시간처럼 긴 값의 지표. 큰 숫자 크기로는 좁은 칸에서 두 줄로 꺾여 한 단계 작게 쓴다. */
const textStat = (...args: Parameters<typeof stat>): HTMLElement => {
  const el = stat(...args)
  el.classList.add('stat--text')
  return el
}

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
  if (!series.length) return emptyState(L('월별 그래프를 그릴 메시지가 없어요', 'No messages to chart by month'), L('이 대화에는 날짜가 든 메시지가 없어요.', 'This chat has no messages with dates.'))
  const max = Math.max(...series.map(([, c]) => c))
  const [peakMonth] = series.find(([, c]) => c === max)!
  const summary = L(
    `${monthLabel(series[0][0])}부터 ${monthLabel(series.at(-1)![0])}까지 ${fmt(series.length)}개월. 가장 많은 달은 ${monthLabel(peakMonth)} ${fmt(max)}개예요.`,
    `${monthLabel(series[0][0])} to ${monthLabel(series.at(-1)![0])}, ${plural(series.length, 'month', 'months')}. The busiest month was ${monthLabel(peakMonth)} with ${plural(max, 'message', 'messages')}.`,
  )
  const STEP = 10 // 막대 8 + 틈 2
  const plot = svg(
    'svg',
    { class: 'dm-chart__plot', viewBox: `0 0 ${series.length * STEP} 100`, preserveAspectRatio: 'none', role: 'img', 'aria-label': L('월별 메시지 막대 그래프', 'Bar chart of messages by month') }, // 요약은 figcaption이 준다
    ...series.map(([k, c], i) => {
      const bh = c ? Math.max((c / max) * 100, 1.5) : 0
      return svg(
        'g',
        {},
        svg('title', {}, L(`${monthLabel(k)}: ${fmt(c)}개`, `${monthLabel(k)}: ${plural(c, 'message', 'messages')}`)),
        svg('rect', { class: 'dm-chart__hit', x: i * STEP, y: 0, width: STEP, height: 100 }), // 막대보다 넓은 툴팁 영역
        svg('rect', { class: 'dm-chart__bar', x: i * STEP + 1, y: 100 - bh, width: STEP - 2, height: bh }),
      )
    }),
  )
  return h(
    'figure',
    { class: 'dm-chart' },
    h('figcaption', { class: 'dm-chart__caption' }, h('h3', { class: 'dm-chart__title', text: L('월별 메시지', 'Messages by month') }), h('p', { class: 'muted', text: summary })),
    h('p', { class: 'dm-chart__max', attrs: { 'aria-hidden': 'true' }, text: L(`최대 ${fmt(max)}개`, `Max ${fmt(max)}`) }),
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
      h('summary', { text: L('월별 숫자 표로 보기', 'Show monthly numbers as a table') }),
      h(
        'table',
        {},
        h('caption', { class: 'sr-only', text: L('월별 메시지 수', 'Messages per month') }),
        h('thead', {}, h('tr', {}, h('th', { text: L('달', 'Month'), attrs: { scope: 'col' } }), h('th', { text: L('메시지', 'Messages'), attrs: { scope: 'col' } }))),
        h('tbody', {}, ...series.map(([k, c]) => h('tr', {}, h('th', { text: monthLabel(k), attrs: { scope: 'row' } }), h('td', { text: L(`${fmt(c)}개`, fmt(c)) })))),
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
    isVanished(p) ? estimateBadge(vanishedReason()) : null,
    p.box === 'message_requests' ? badge(L('메시지 요청', 'Message request')) : null,
  )

/**
 * DM 관계 탭: 1:1 상대 목록 → 상세(지표 + 월별 그래프), 멀어진 사람, 단체방, 계산 기준.
 * 상세는 '#dm/대화ID' 주소라 뒤로 가기가 목록으로 돌아온다. sub는 처음 열 대화 ID이고,
 * 돌려주는 함수는 같은 탭 안에서 주소가 바뀔 때 main.ts가 부른다(검색어·정렬을 지킨 채 목록/상세를 바꾼다).
 */
export function renderDm(el: HTMLElement, d: ExportData, sub: string | null = null): ((sub: string | null) => void) | void {
  if (d.threads === null) return el.replaceChildren(viewTitle(L('DM 관계', 'DMs')), noDmData(d.dmSkippedLoose))
  const partners = dmStats(d.threads, d.me.name, d.exportedAt)
  const groups = groupStats(d.threads, d.me.name)
  const drifted = partners.filter((p) => p.drifted)
  let query = ''
  let order: PartnerOrder = 'total'
  // 상세에서 돌아올 때 초점을 돌려줄 행
  let back: { p: PartnerStats; where: 'drift' | 'list' } | null = null
  let restore: HTMLElement | null = null
  let fromList = false // 목록에서 눌러 상세로 왔으면 "대화 상대 목록" 버튼이 뒤로 가기로 돌아간다

  const rowButton = (p: PartnerStats, where: 'drift' | 'list') => {
    const b = h(
      'button',
      { class: 'dm-row', attrs: { type: 'button' }, on: { click: () => { back = { p, where }; fromList = true; location.hash = subHash('dm', p.threadId) } } },
      partnerName(p),
      h('span', { class: 'dm-row__meta', text: L(`메시지 ${fmt(p.total)}개 · 마지막 ${day(p.last)}`, `${plural(p.total, 'message', 'messages')} · last ${day(p.last)}`) }),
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
    fromList = false
    const search = h('input', {
      class: 'field__input',
      attrs: { id: 'dm-search', type: 'search', autocomplete: 'off', autocorrect: 'off', spellcheck: 'false', placeholder: L('예: 민지', 'e.g. Alex') },
      on: { input: () => { query = search.value; draw() } },
    })
    search.value = query
    const sort = h(
      'select',
      { class: 'field__input', attrs: { id: 'dm-sort' }, on: { change: () => { order = sort.value as PartnerOrder; draw() } } },
      h('option', { text: L('메시지 많은 순', 'Most messages'), attrs: { value: 'total' } }),
      h('option', { text: L('최근 대화 순', 'Most recent'), attrs: { value: 'recent' } }),
    )
    sort.value = order
    const count = h('p', { class: 'muted' })
    const live = announcer()
    const results = h('div', { class: 'dm-results' })

    /** announce면 결과 수를 화면 읽기에 전한다. 첫 렌더는 읽지 않는다. */
    function draw(announce = true): void {
      const shown = pickPartners(partners, query, order)
      const q = query.trim()
      count.textContent = q
        ? L(`${fmt(partners.length)}명 중 ${fmt(shown.length)}명`, `${fmt(shown.length)} of ${plural(partners.length, 'person', 'people')}`)
        : L(`1:1 대화 상대 ${fmt(partners.length)}명`, `${plural(partners.length, 'person', 'people')} you talk to one-on-one`)
      if (announce) live.say(count.textContent)
      const empty = q
        ? emptyState(
            L(`"${q}"와 맞는 상대가 없어요`, `No one matches "${q}"`),
            L('표시 이름 일부만 입력해도 찾을 수 있어요.', 'You can search with just part of a display name.'),
            button(L('검색 지우기', 'Clear search'), () => { search.value = query = ''; draw(); search.focus() }),
          )
        : emptyState(L('1:1 대화가 없어요', 'No one-on-one chats'), L('이 내보내기의 DM에는 메시지가 있는 1:1 대화가 없어요.', 'The DMs in this export have no one-on-one chats with messages.'))
      // shortcut: 상대가 수천 명이어도 한 번에 그린다. 느리면 follow.ts처럼 나눠 그린다.
      results.replaceChildren(rowList(shown, L('대화 상대 목록', 'People you talk to'), 'list', empty))
    }

    const groupRow = (g: GroupStats) =>
      h(
        'div',
        { class: 'dm-group' },
        h('span', { class: 'dm-name__text', text: g.title || L('이름 없는 단체방', 'Unnamed group chat') }),
        h('span', {
          class: 'dm-row__meta',
          text: L(
            `내 메시지 ${fmt(g.mine)} / 전체 ${fmt(g.total)}${g.total ? ` (${pct(g.mine / g.total)})` : ''} · 마지막 ${day(g.last)}`,
            `You ${fmt(g.mine)} / total ${fmt(g.total)}${g.total ? ` (${pct(g.mine / g.total)})` : ''} · last ${day(g.last)}`,
          ),
        }),
      )

    draw(false)
    const title = viewTitle(L('DM 관계', 'DMs'))
    el.replaceChildren(
      title,
      h('p', {
        class: 'muted',
        text: L(
          `1:1 대화 ${fmt(partners.length)}개 · 단체방 ${fmt(groups.length)}개 · 내보내기 시점 ${day(d.exportedAt)}`,
          `${plural(partners.length, 'one-on-one chat', 'one-on-one chats')} · ${plural(groups.length, 'group chat', 'group chats')} · exported ${day(d.exportedAt)}`,
        ),
      }),
      h(
        'section',
        { class: 'dm-section', attrs: { 'aria-labelledby': 'dm-drift-title' } },
        h('h2', { class: 'panel__title', text: L('멀어진 사람', 'Drifted apart'), attrs: { id: 'dm-drift-title' } }),
        h(
          'p',
          { class: 'muted' },
          `${driftRule(DM_DEFAULTS)} ${L('날짜로만 고른 것이라 왜 대화가 끊겼는지는 알 수 없어요.', "These are picked by date only, so it can't tell why a chat stopped.")} `,
          estimateBadge(driftReason()),
        ),
        rowList(
          drifted,
          L('멀어진 사람 목록', 'People you drifted apart from'),
          'drift',
          emptyState(L('멀어진 사람이 없어요', 'No one has drifted apart'), L('예전에 활발했다가 최근 대화가 끊긴 1:1 상대가 없어요.', 'No one-on-one chat was active and then went quiet.')),
        ),
      ),
      h(
        'section',
        { class: 'dm-section', attrs: { 'aria-labelledby': 'dm-list-title' } },
        h('h2', { class: 'panel__title', text: L('대화 상대', 'Chats'), attrs: { id: 'dm-list-title' } }),
        h('p', { class: 'muted', text: L('상대를 고르면 주고받은 패턴과 월별 그래프를 볼 수 있어요.', 'Pick someone to see how you message each other and a monthly chart.') }),
        h(
          'div',
          { class: 'follow-tools' },
          h('div', { class: 'field' }, h('label', { class: 'field__label', text: L('이름 검색', 'Search names'), attrs: { for: 'dm-search' } }), search),
          h('div', { class: 'field' }, h('label', { class: 'field__label', text: L('정렬', 'Sort'), attrs: { for: 'dm-sort' } }), sort),
        ),
        count,
        live.el,
        results,
      ),
      h(
        'section',
        { class: 'dm-section', attrs: { 'aria-labelledby': 'dm-group-title' } },
        h('h2', { class: 'panel__title', text: L('단체방', 'Group chats'), attrs: { id: 'dm-group-title' } }),
        h('p', { class: 'muted', text: L('단체방은 사람별로 나누지 않고 내 참여량만 보여줘요.', 'For group chats, only your share is shown, not each person.') }),
        list(groups, groupRow, {
          label: L('단체방 목록', 'Group chat list'),
          empty: emptyState(L('단체방이 없어요', 'No group chats'), L('이 내보내기에는 3명 이상이 참여한 대화가 없어요.', 'This export has no chats with 3 or more people.')),
        }),
      ),
      panel(h('h2', { class: 'panel__title', text: L('계산 기준', 'How this is calculated') }), h('ul', { class: 'dm-criteria' }, ...criteria().map((c) => h('li', { text: c })))),
    )
    ;((restore as HTMLElement | null) ?? title).focus() // 상세에서 돌아오면 누른 행으로
  }

  function showDetail(p: PartnerStats): void {
    const heading = h('h2', { class: 'dm-detail__title', attrs: { tabindex: '-1' } }, partnerName(p))
    const toList = button('', () => (fromList ? history.back() : (location.hash = '#dm')), 'quiet')
    toList.append(h('span', { text: '←', attrs: { 'aria-hidden': 'true' } }), L(' 대화 상대 목록', ' Back to chats'))
    const starts = p.initiatedByMe === null ? 0 : Math.round(p.initiatedByMe * p.sessions)
    el.replaceChildren(
      viewTitle(L('DM 관계', 'DMs')),
      toList,
      h(
        'article',
        { class: 'dm-detail' },
        heading,
        h('p', { class: 'muted', text: `${day(p.first)} – ${day(p.last)}` }),
        p.drifted ? h('p', { class: 'muted' }, badge(L('멀어진 사람', 'Drifted apart')), ' ', estimateBadge(driftReason()), ` ${driftRule(DM_DEFAULTS)}`) : null,
        isVanished(p)
          ? h('p', {
              class: 'muted',
              text: L(`상대 이름이 "Instagram 사용자"로 바뀐 대화예요. ${vanishedReason()}.`, `The other person's name in this chat changed to "Instagram User". ${vanishedReason()}.`),
            })
          : null,
        statGrid(
          stat(L('총 메시지', 'Total messages'), p.total, L(`나 ${fmt(p.mine)} / 상대 ${fmt(p.theirs)}`, `You ${fmt(p.mine)} / them ${fmt(p.theirs)}`)),
          stat(
            L('내가 먼저 말 건 비율', 'Chats you started'),
            p.initiatedByMe === null ? null : pct(p.initiatedByMe),
            L(`대화 ${fmt(p.sessions)}번 중 ${fmt(starts)}번`, `${fmt(starts)} of ${plural(p.sessions, 'conversation', 'conversations')}`),
          ),
          textStat(L('내 답장 중앙값', 'Your median reply time'), p.myReplyMin === null ? null : fmtMinutes(p.myReplyMin)),
          textStat(L('상대 답장 중앙값', 'Their median reply time'), p.theirReplyMin === null ? null : fmtMinutes(p.theirReplyMin)),
          textStat(L('마지막 대화', 'Last chat'), day(p.last)),
        ),
        monthlyChart(p.monthly),
        h('ul', { class: 'dm-criteria muted' }, ...criteria().slice(0, 2).map((c) => h('li', { text: c }))),
      ),
    )
    heading.focus()
  }

  function update(next: string | null): void {
    const p = next === null ? undefined : partners.find((x) => x.threadId === next)
    if (p) showDetail(p)
    else showOverview()
  }
  update(sub)
  return update
}
