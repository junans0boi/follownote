import { L, locale, plural } from '../i18n'
import { dataRanges, followCounts, looksShortPeriod, rangeLabel, shortcutCounts, type DataRange } from '../metrics/summary'
import type { ExportData } from '../parse/types'
import type { Tab } from './shell'
import { emptyState, estimateBadge, fmt, h, panel, stat, statGrid, unavailableBadge } from './components'
import { compareBase } from './views/compare'

const day = (ms: number): string => new Date(ms).toLocaleDateString(locale())
/** "12월 8일"(December 8). 올해가 아니면 "2025년 12월 8일" */
const monthDay = (ms: number): string =>
  new Date(ms).toLocaleDateString(locale(), { year: new Date(ms).getFullYear() === new Date().getFullYear() ? undefined : 'numeric', month: 'long', day: 'numeric' })

/** 데이터에 없어 어떤 방법으로도 보여줄 수 없는 것 (SPEC §8). */
const faq = (): [question: string, answer: string][] => [
  [
    L('내 프로필 방문자 명단을 볼 수 있나요?', 'Can I see who visited my profile?'),
    L(
      'Instagram 내보내기에는 방문 수만 있고 누가 방문했는지는 없어요. 공식 인사이트가 들어 있으면 요약에 최근 90일 방문 수를 보여줘요.',
      'Instagram exports include only the number of visits, not who visited. If official insights are included, the summary shows your profile visits from the last 90 days.',
    ),
  ],
  [
    L('나를 차단한 사람을 확정할 수 있나요?', 'Can I find out for sure who blocked me?'),
    L(
      '차단 여부는 내보내기에 기록되지 않아요. "사라진 사람"은 차단, 계정 삭제, 비활성화를 구분할 수 없어서 추정으로만 보여줘요.',
      'Blocks aren\'t recorded in the export. "Vanished" can\'t tell blocking, deleted accounts, and deactivation apart, so it\'s shown only as an estimate.',
    ),
  ],
  [
    L('다른 사람이 누른 좋아요를 볼 수 있나요?', 'Can I see likes from other people?'),
    L(
      '내보내기에는 내가 누른 좋아요만 들어 있어요. 다른 사람이 누른 좋아요는 내 게시물에 눌린 것까지 목록으로 제공되지 않아요.',
      'The export includes only the likes you gave. Likes from other people, even on your own posts, aren\'t provided as a list.',
    ),
  ],
]

/** 요약 탭: 맞팔 안 하는 사람 수(큰 숫자)와 지난 기록 대비 변화, 팔로워·팔로잉·서로 팔로우 칸, 바로 가기, 공식 인사이트, 종류별 기간, 제공 불가 FAQ. */
export function renderSummary(el: HTMLElement, d: ExportData): void {
  const ranges = dataRanges(d)
  const now = followCounts(d.followers, d.following)
  const base = compareBase()
  const prev = base && followCounts(base.followers, base.following)
  const value = { followers: d.followers?.length ?? null, following: d.following?.length ?? null, mutual: now?.mutual ?? null }
  el.replaceChildren(
    h(
      'section',
      { class: 'hero' },
      h(
        'h1',
        { class: 'view-title hero__title', attrs: { tabindex: '-1' } },
        // 긴 아이디는 자르지 않고 줄을 바꾼다. 이름은 쓰지 않는다(me.name은 DM 기준이라 아이디일 수 있다).
        h('span', { class: 'hero__label', text: d.me.username ? L(`@${d.me.username}님을 맞팔 안 하는 사람`, `Not following @${d.me.username} back`) : L('나를 맞팔 안 하는 사람', 'Not following you back') }),
        now
          ? h('span', { class: 'hero__count' }, fmt(now.notFollowingBack), h('span', { class: 'hero__unit', text: L('명', now.notFollowingBack === 1 ? 'person' : 'people') }))
          : h('span', { class: 'hero__count hero__count--none', text: L('팔로우 데이터 없음', 'No follow data') }),
      ),
      now && prev ? deltaPill(now.notFollowingBack - prev.notFollowingBack) : rangeLine(ranges),
    ),
    h(
      'div',
      { class: 'sheet' },
      h(
        'section',
        { class: 'sheet__head' },
        h('h2', { class: 'sheet__title', text: base && prev ? L(`${monthDay(base.takenAt)} 기록과 비교`, `Compared with your ${monthDay(base.takenAt)} record`) : L('팔로우 현황', 'Follow overview') }),
        h(
          'dl',
          { class: 'tiles' },
          ...tiles().map(([key, label, color, upGood]) => {
            const n = value[key]
            const before = prev?.[key]
            return h(
              'div',
              { class: `tile tile--${color}` },
              h('dt', { class: 'tile__label', text: label }),
              h('dd', { class: n === null ? 'tile__value tile__value--none' : 'tile__value', text: n === null ? L('데이터 없음', 'No data') : fmt(n) }),
              n !== null && before !== undefined ? h('dd', {}, chip(n - before, upGood)) : null,
            )
          }),
        ),
      ),
      shortcutsPanel(d),
      ...insightsPanel(d),
      rangesPanel(ranges, d.exportedAt),
      panel(
        h('h2', { class: 'panel__title', text: L('자주 묻는 질문', 'Common questions') }),
        ...faq().map(([q, a]) => h('details', { class: 'faq' }, h('summary', {}, h('span', { text: q }), unavailableBadge()), h('p', { class: 'muted', text: a }))),
      ),
    ),
  )
}

/** 파스텔 칸: [값 열쇠, 이름, 색, 늘면 좋은 쪽인가(null이면 좋고 나쁨 없음)] */
const tiles = (): ['followers' | 'following' | 'mutual', string, string, boolean | null][] => [
  ['followers', L('팔로워', 'Followers'), 'mint', true],
  ['following', L('팔로잉', 'Following'), 'peach', null],
  ['mutual', L('서로 팔로우', 'Mutuals'), 'lemon', true],
]

/** 맞팔 안 하는 사람이 지난 기록보다 얼마나 변했는지. 늘면 나쁜 쪽(빨강), 줄면 좋은 쪽(초록). */
function deltaPill(n: number): HTMLElement {
  const [dir, tone, text] =
    n > 0
      ? ['up', 'bad', L(`지난번보다 ${fmt(n)}명 늘었어요`, `${fmt(n)} more than last time`)]
      : n < 0
        ? ['down', 'good', L(`지난번보다 ${fmt(-n)}명 줄었어요`, `${fmt(-n)} fewer than last time`)]
        : ['flat', '', L('지난번과 같아요', 'Same as last time')]
  return h('p', { class: 'hero__delta' }, h('span', { class: `trend trend--${dir}${tone && ` trend--${tone}`}`, attrs: { 'aria-hidden': 'true' } }), text)
}

/** 지난 기록이 없을 때 큰 숫자 아래에 데이터 기간을 둔다. */
function rangeLine(ranges: DataRange[]): HTMLElement | null {
  if (!ranges.length) return null
  const from = Math.min(...ranges.map((r) => r.from))
  const to = Math.max(...ranges.map((r) => r.to))
  return h('p', { class: 'hero__range', text: L(`${day(from)} ~ ${day(to)} 데이터`, `Data from ${day(from)} to ${day(to)}`) })
}

/** 칸 아래 변화 칩. 숫자 앞 삼각형은 CSS로 그리고, 화면 읽기에는 "늘어남/줄어듦"을 읽힌다. */
function chip(n: number, upGood: boolean | null): HTMLElement {
  if (n === 0) return h('span', { class: 'chip chip--flat', text: L('변화 없음', 'No change') })
  const up = n > 0
  const tone = upGood === null ? '' : up === upGood ? ' chip--good' : ' chip--bad'
  return h('span', { class: `chip chip--${up ? 'up' : 'down'}${tone}` }, fmt(Math.abs(n)), h('span', { class: 'sr-only', text: up ? L(' 늘어남', ' up') : L(' 줄어듦', ' down') }))
}

/** 공식 인사이트. 프로필 방문 수나 언팔 수가 하나라도 있을 때만 보인다. */
function insightsPanel(d: ExportData): HTMLElement[] {
  const ins = d.insights
  if (!ins || (ins.profileVisits === undefined && ins.unfollows === undefined)) return []
  return [
    panel(
      h('h2', { class: 'panel__title', text: L('최근 90일 · Instagram 공식 수치', 'Last 90 days · Official Instagram numbers') }),
      statGrid(stat(L('프로필 방문', 'Profile visits'), ins.profileVisits ?? null, ins.period), stat(L('언팔', 'Unfollows'), ins.unfollows ?? null, ins.period)),
      h('p', { class: 'muted summary-note' }, unavailableBadge(), ` ${L('누가 방문했는지는 Instagram이 제공하지 않습니다', "Instagram doesn't show who visited your profile")}`),
    ),
  ]
}

/** 다른 탭으로 가는 입구. 파일이 없으면 "데이터 없음"을 보이고, 누르면 그 탭의 다시 받는 법 안내로 간다. */
function shortcutsPanel(d: ExportData): HTMLElement {
  const c = shortcutCounts(d)
  const people = (n: number) => L(`${fmt(n)}명`, plural(n, 'person', 'people'))
  const rows: [Tab, string, number | null, (n: number) => string, string?][] = [
    ['follow', L('맞팔 아님', 'Not following back'), c.notFollowingBack, people],
    ['vanished', L('사라진 사람', 'Vanished'), c.vanished, people, L('차단, 계정 삭제, 비활성화를 구분할 수 없음', "Can't tell blocking, deleted accounts, and deactivation apart")],
    ['dm', L('멀어진 사람', 'Drifted apart'), c.drifted, people, L('예전에 활발했던 대화가 최근 끊긴 것만으로 판단', 'Based only on once-active chats that went quiet recently')],
    ['security', L('드문 기기', 'Rare devices'), c.rareDevices, (n) => L(`${fmt(n)}개`, plural(n, 'device', 'devices')), L('로그인한 날이 적은 기기. 내 기기일 수도 있음', 'Devices used to log in on only a few days. They may be yours')],
  ]
  return h(
    'section',
    { class: 'sheet__head' },
    h('h2', { class: 'sheet__title', text: L('바로 가기', 'Shortcuts') }),
    h(
      'ul',
      { class: 'list', attrs: { 'aria-label': L('바로 가기', 'Shortcuts') } },
      ...rows.map(([tab, label, n, unit, estimate]) =>
        h(
          'li',
          { class: 'list__row shortcut' },
          h(
            'a',
            { class: 'shortcut__link', attrs: { href: `#${tab}` } },
            h('span', { class: 'shortcut__label' }, h('span', { text: label }), estimate ? estimateBadge(estimate) : null),
            h('span', { class: n === null ? 'shortcut__value shortcut__value--none' : 'shortcut__value', text: n === null ? L('데이터 없음', 'No data') : unit(n) }),
          ),
        ),
      ),
    ),
  )
}

/** 데이터 종류별 가장 이른·늦은 날짜. 기간을 짧게 골라 받았으면 여기서 드러난다. */
function rangesPanel(ranges: ReturnType<typeof dataRanges>, exportedAt: number): HTMLElement {
  const title = h('h2', { class: 'panel__title', text: L('데이터 종류별 기간', 'Date range by data type') })
  if (!ranges.length) return panel(title, emptyState(L('날짜가 든 데이터가 없어요', 'No data with dates')))
  const short = looksShortPeriod(ranges, exportedAt)
  return panel(
    title,
    h(
      'div',
      { class: 'sec-table-wrap', attrs: { tabindex: '0', role: 'region', 'aria-label': L('데이터 종류별 기간 표', 'Date range by data type table') } },
      h(
        'table',
        { class: 'sec-table' },
        h('caption', { class: 'sr-only', text: L('데이터 종류별 처음과 마지막 날짜', 'First and last date for each data type') }),
        h('thead', {}, h('tr', {}, ...[L('종류', 'Type'), L('처음', 'First'), L('마지막', 'Last')].map((t) => h('th', { text: t, attrs: { scope: 'col' } })))),
        h('tbody', {}, ...ranges.map((r) => h('tr', {}, h('th', { text: rangeLabel(r.kind), attrs: { scope: 'row' } }), h('td', { text: day(r.from) }), h('td', { text: day(r.to) })))),
      ),
    ),
    short
      ? h(
          'p',
          { class: 'summary-note' },
          estimateBadge(L('내보낼 때 고른 기간은 파일에 기록되지 않음', "The date range you chose isn't recorded in the file")),
          L(
            ' 모든 데이터가 최근 1년 안에서 시작해요. 내보낼 때 기간을 "전체"보다 짧게 골랐을 수 있어요. 전부 보려면 기간 "전체"로 다시 받아 주세요. 계정을 만든 지 1년이 안 됐다면 그대로 맞아요.',
            ' All your data starts within the last year. You may have chosen a shorter date range than "All time" when exporting. To see everything, request it again with "All time". If your account is less than a year old, this is expected.',
          ),
        )
      : h('p', { class: 'muted', text: L(
            '어떤 종류의 처음 날짜가 계정을 만든 때보다 한참 늦다면, 내보낼 때 기간을 "전체"보다 짧게 골랐을 수 있어요.',
            'If a type\'s first date is much later than when you created your account, you may have chosen a shorter date range than "All time" when exporting.',
          ),
        }),
  )
}
