import { dataRanges, looksShortPeriod, RANGE_LABELS, shortcutCounts } from '../metrics/summary'
import type { ExportData } from '../parse/types'
import type { Tab } from './shell'
import { emptyState, estimateBadge, fmt, h, panel, stat, statGrid, unavailableBadge, viewTitle } from './components'

const day = (ms: number): string => new Date(ms).toLocaleDateString('ko-KR')
const NO_VISITORS = '누가 방문했는지는 Instagram이 제공하지 않습니다'

/** 데이터에 없어 어떤 방법으로도 보여줄 수 없는 것 (SPEC §8). */
const FAQ: [question: string, answer: string][] = [
  [
    '내 프로필 방문자 명단을 볼 수 있나요?',
    'Instagram 내보내기에는 방문 수만 있고 누가 방문했는지는 없어요. 공식 인사이트가 들어 있으면 요약에 최근 90일 방문 수를 보여줘요.',
  ],
  [
    '나를 차단한 사람을 확정할 수 있나요?',
    '차단 여부는 내보내기에 기록되지 않아요. "사라진 사람"은 차단, 계정 삭제, 비활성화를 구분할 수 없어서 추정으로만 보여줘요.',
  ],
  [
    '다른 사람이 누른 좋아요를 볼 수 있나요?',
    '내보내기에는 내가 누른 좋아요만 들어 있어요. 다른 사람이 누른 좋아요는 내 게시물에 눌린 것까지 목록으로 제공되지 않아요.',
  ],
]

/** 요약 탭: 아이디·전체 기간, 팔로워·팔로잉, 공식 인사이트(있을 때만), 바로 가기, 종류별 기간, 제공 불가 FAQ. */
export function renderSummary(el: HTMLElement, d: ExportData): void {
  const ranges = dataRanges(d)
  const from = Math.min(...ranges.map((r) => r.from))
  const to = Math.max(...ranges.map((r) => r.to))
  el.replaceChildren(
    viewTitle('요약'),
    h(
      'div',
      { class: 'summary-head' },
      // 긴 아이디는 자르지 않고 줄을 바꾼다. 이름은 쓰지 않는다(me.name은 DM 기준이라 아이디일 수 있다).
      d.me.username ? h('p', { class: 'summary-head__id', text: `@${d.me.username}` }) : null,
      ranges.length ? h('p', { class: 'muted', text: `${day(from)} ~ ${day(to)} 데이터` }) : null,
    ),
    statGrid(stat('팔로워', d.followers?.length ?? null), stat('팔로잉', d.following?.length ?? null)),
    ...insightsPanel(d),
    shortcutsPanel(d),
    rangesPanel(ranges, d.exportedAt),
    panel(
      h('h2', { class: 'panel__title', text: '자주 묻는 질문' }),
      ...FAQ.map(([q, a]) => h('details', { class: 'faq' }, h('summary', {}, h('span', { text: q }), unavailableBadge()), h('p', { class: 'muted', text: a }))),
    ),
  )
}

/** 공식 인사이트. 프로필 방문 수나 언팔 수가 하나라도 있을 때만 보인다. */
function insightsPanel(d: ExportData): HTMLElement[] {
  const ins = d.insights
  if (!ins || (ins.profileVisits === undefined && ins.unfollows === undefined)) return []
  return [
    panel(
      h('h2', { class: 'panel__title', text: '최근 90일 · Instagram 공식 수치' }),
      statGrid(stat('프로필 방문', ins.profileVisits ?? null, ins.period), stat('언팔', ins.unfollows ?? null, ins.period)),
      h('p', { class: 'muted summary-note' }, unavailableBadge(), ` ${NO_VISITORS}`),
    ),
  ]
}

/** 다른 탭으로 가는 입구. 파일이 없으면 "데이터 없음"을 보이고, 누르면 그 탭의 다시 받는 법 안내로 간다. */
function shortcutsPanel(d: ExportData): HTMLElement {
  const c = shortcutCounts(d)
  const rows: [Tab, string, number | null, string, string?][] = [
    ['follow', '맞팔 아님', c.notFollowingBack, '명'],
    ['vanished', '사라진 사람', c.vanished, '명', '차단, 계정 삭제, 비활성화를 구분할 수 없음'],
    ['dm', '멀어진 사람', c.drifted, '명', '예전에 활발했던 대화가 최근 끊긴 것만으로 판단'],
    ['security', '드문 기기', c.rareDevices, '개', '로그인한 날이 적은 기기. 내 기기일 수도 있음'],
  ]
  return panel(
    h('h2', { class: 'panel__title', text: '바로 가기' }),
    h(
      'ul',
      { class: 'list', attrs: { 'aria-label': '바로 가기' } },
      ...rows.map(([tab, label, n, unit, estimate]) =>
        h(
          'li',
          { class: 'list__row shortcut' },
          h(
            'a',
            { class: 'shortcut__link', attrs: { href: `#${tab}` } },
            h('span', { class: 'shortcut__label' }, label, estimate ? estimateBadge(estimate) : null),
            h('span', { class: n === null ? 'shortcut__value shortcut__value--none' : 'shortcut__value', text: n === null ? '데이터 없음' : `${fmt(n)}${unit}` }),
          ),
        ),
      ),
    ),
  )
}

/** 데이터 종류별 가장 이른·늦은 날짜. 기간을 짧게 골라 받았으면 여기서 드러난다. */
function rangesPanel(ranges: ReturnType<typeof dataRanges>, exportedAt: number): HTMLElement {
  const title = h('h2', { class: 'panel__title', text: '데이터 종류별 기간' })
  if (!ranges.length) return panel(title, emptyState('날짜가 든 데이터가 없어요'))
  const short = looksShortPeriod(ranges, exportedAt)
  return panel(
    title,
    h(
      'div',
      { class: 'sec-table-wrap', attrs: { tabindex: '0', role: 'region', 'aria-label': '데이터 종류별 기간 표' } },
      h(
        'table',
        { class: 'sec-table' },
        h('caption', { class: 'sr-only', text: '데이터 종류별 처음과 마지막 날짜' }),
        h('thead', {}, h('tr', {}, ...['종류', '처음', '마지막'].map((t) => h('th', { text: t, attrs: { scope: 'col' } })))),
        h('tbody', {}, ...ranges.map((r) => h('tr', {}, h('th', { text: RANGE_LABELS[r.kind], attrs: { scope: 'row' } }), h('td', { text: day(r.from) }), h('td', { text: day(r.to) })))),
      ),
    ),
    short
      ? h(
          'p',
          { class: 'summary-note' },
          estimateBadge('내보낼 때 고른 기간은 파일에 기록되지 않음'),
          ' 모든 데이터가 최근 1년 안에서 시작해요. 내보낼 때 기간을 "전체"보다 짧게 골랐을 수 있어요. 전부 보려면 기간 "전체"로 다시 받아 주세요. 계정을 만든 지 1년이 안 됐다면 그대로 맞아요.',
        )
      : h('p', { class: 'muted', text: '어떤 종류의 처음 날짜가 계정을 만든 때보다 한참 늦다면, 내보낼 때 기간을 "전체"보다 짧게 골랐을 수 있어요.' }),
  )
}
