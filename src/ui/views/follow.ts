import { followStatus } from '../../metrics/follow'
import type { ExportData, FollowEntry } from '../../parse/types'
import { announcer, button, emptyState, estimateBadge, fmt, h, viewTitle } from '../components'
import { L, locale, plural } from '../../i18n'

export type FollowOrder = 'date' | 'name'
type Kind = 'notFollowingBack' | 'fans' | 'mutual'

const PAGE = 200 // 수천 명 목록은 이만큼씩 나눠 그린다
const deactivated = (): string => L('비활성화한 계정이 섞여 있을 수 있음', 'May include deactivated accounts')
// 팔로워·팔로잉 파일에는 아이디만 있다. 이름은 다른 파일(친한 친구, 추천 제외 등)에 남은 계정만 보인다.
const namesNote = (): string =>
  L(
    'Instagram 내보내기의 팔로워·팔로잉 목록에는 아이디만 있어요. 이름은 친한 친구, 숨긴 추천 같은 다른 파일에 남아 있는 계정만 함께 보여요.',
    'The followers and following lists in an Instagram export only have usernames. Names show only for accounts that also appear in other files, like close friends or hidden suggestions.',
  )

const kinds = (): { key: Kind; label: string; date: string; empty: [string, string]; estimate?: boolean }[] => [
  {
    key: 'notFollowingBack',
    label: L('맞팔 아님', 'Not following back'),
    date: L('내가 팔로우한 날', 'when you followed them'),
    empty: [L('맞팔 아닌 계정이 없어요', 'Everyone follows you back'), L('내가 팔로우하는 계정이 모두 나를 팔로우하고 있어요.', 'Every account you follow also follows you.')],
    estimate: true,
  },
  {
    key: 'fans',
    label: L('나만 받음', 'Fans'),
    date: L('상대가 나를 팔로우한 날', 'when they followed you'),
    empty: [L('나만 받는 팔로워가 없어요', 'No fans'), L('나를 팔로우하는 계정을 모두 나도 팔로우하고 있어요.', 'You follow back every account that follows you.')],
  },
  {
    key: 'mutual',
    label: L('서로 팔로우', 'Mutuals'),
    date: L('내가 팔로우한 날', 'when you followed them'),
    empty: [L('서로 팔로우하는 계정이 없어요', 'No mutuals'), L('내가 팔로우하면서 나를 팔로우하는 계정이 아직 없어요.', 'None of the accounts you follow follow you back yet.')],
  },
]

/** 아이디·이름 검색(대소문자·앞의 @ 무시)과 정렬. 날짜순은 최근 먼저. */
export function pickVisible(items: FollowEntry[], query: string, order: FollowOrder, names?: Map<string, string> | null): FollowEntry[] {
  const q = query.trim().replace(/^@/, '').toLowerCase()
  const match = (e: FollowEntry) => e.username.toLowerCase().includes(q) || !!names?.get(e.username)?.toLowerCase().includes(q)
  const hits = q ? items.filter(match) : [...items]
  return hits.sort((a, b) => (order === 'date' && b.since - a.since) || a.username.localeCompare(b.username, 'en'))
}

/** 라디오 묶음의 화살표 키 이동. 다음에 고를 칸 번호, 해당 없는 키면 null. 끝에서는 처음으로 돈다. */
export function radioKeyIndex(key: string, i: number, n: number): number | null {
  if (key === 'ArrowRight' || key === 'ArrowDown') return (i + 1) % n
  if (key === 'ArrowLeft' || key === 'ArrowUp') return (i - 1 + n) % n
  if (key === 'Home') return 0
  if (key === 'End') return n - 1
  return null
}

export const profileUrl = (username: string): string => `https://www.instagram.com/${encodeURIComponent(username)}/`

const day = (since: number): string => (since ? new Date(since * 1000).toLocaleDateString(locale()) : L('날짜 없음', 'No date'))

function row(e: FollowEntry, name?: string): HTMLLIElement {
  return h(
    'li',
    { class: 'list__row follow-row' },
    // 사용자가 누를 때만 이동한다. 새 탭으로 열어 분석 화면을 잃지 않게 한다.
    h(
      'a',
      { class: 'follow-row__link', attrs: { href: profileUrl(e.username), target: '_blank', rel: 'noopener noreferrer' } },
      h('span', { class: 'follow-row__id', text: `@${e.username}` }),
      name ? h('span', { class: 'follow-row__name', text: name }) : null,
      h('span', { class: 'sr-only', text: L(' (새 탭에서 Instagram 프로필 열기)', ' (opens Instagram profile in a new tab)') }),
    ),
    h('span', { class: 'follow-row__date', text: day(e.since) }),
  )
}

/** 맞팔 탭: 맞팔 아님 / 나만 받음 / 서로 팔로우 세 목록. 검색·정렬·프로필 링크. */
export function renderFollow(el: HTMLElement, d: ExportData): void {
  if (!d.followers || !d.following) {
    el.replaceChildren(
      viewTitle(L('맞팔 현황', 'Follows')),
      emptyState(
        !d.followers && !d.following
          ? L('팔로워와 팔로잉 파일이 내보내기에 없어요', 'Your export has no followers or following files')
          : L(`${d.followers ? '팔로잉' : '팔로워'} 파일이 내보내기에 없어요`, `Your export has no ${d.followers ? 'following' : 'followers'} file`),
        L(
          '맞팔을 비교하려면 팔로워와 팔로잉이 모두 필요해요. 내보내기를 받을 때 "팔로워 및 팔로잉" 항목을 포함해 다시 받아 주세요.',
          'You need both followers and following to compare. Request your export again with "Followers and following" included.',
        ),
      ),
    )
    return
  }
  const lists = followStatus(d.followers, d.following)
  const KINDS = kinds()
  let kind: Kind = 'notFollowingBack'
  let order: FollowOrder = 'date'

  // 셋 중 하나만 고르는 목록 선택이라 라디오 묶음이다. 화살표 키로 옮기며 고르고, Tab은 고른 칸에만 멈춘다
  const choose = (i: number) => {
    kind = KINDS[i].key
    draw()
    segButtons[i].focus()
  }
  const segButtons = KINDS.map((k, i) =>
    h(
      'button',
      {
        class: 'follow-seg__btn',
        attrs: { type: 'button', role: 'radio' },
        on: {
          click: () => choose(i),
          keydown: (e) => {
            const next = radioKeyIndex(e.key, i, KINDS.length)
            if (next === null) return
            e.preventDefault()
            choose(next)
          },
        },
      },
      h('span', { text: k.label }),
      h('span', { class: 'follow-seg__count', text: L(`${fmt(lists[k.key].length)}명`, fmt(lists[k.key].length)) }),
    ),
  )
  const search = h('input', {
    class: 'field__input',
    attrs: { id: 'follow-search', type: 'search', autocomplete: 'off', autocorrect: 'off', autocapitalize: 'none', spellcheck: 'false', placeholder: L('예: mina.k', 'e.g. mina.k') },
    on: { input: () => draw() },
  })
  const sort = h(
    'select',
    { class: 'field__input', attrs: { id: 'follow-sort' }, on: { change: () => { order = sort.value as FollowOrder; draw() } } },
    h('option', { text: L('날짜순 (최근 먼저)', 'By date (newest first)'), attrs: { value: 'date' } }),
    h('option', { text: L('이름순', 'By name'), attrs: { value: 'name' } }),
  )
  const count = h('p', { class: 'muted' })
  const live = announcer()
  const results = h('div', { class: 'follow-results' })

  /** announce면 결과 수를 화면 읽기에 전한다. 첫 렌더는 읽지 않는다. */
  function draw(announce = true): void {
    const k = KINDS.find((x) => x.key === kind)!
    segButtons.forEach((b, i) => {
      b.setAttribute('aria-checked', String(KINDS[i].key === kind))
      b.tabIndex = KINDS[i].key === kind ? 0 : -1
    })
    const all = lists[kind]
    const shown = pickVisible(all, search.value, order, d.names)
    const q = search.value.trim()
    count.textContent = q
      ? L(`${k.label} ${fmt(all.length)}명 중 ${fmt(shown.length)}명`, `${k.label}: ${fmt(shown.length)} of ${plural(all.length, 'person', 'people')}`)
      : L(`${k.label} ${fmt(all.length)}명 · 날짜는 ${k.date}`, `${k.label}: ${plural(all.length, 'person', 'people')} · Dates show ${k.date}`)
    if (announce) live.say(count.textContent)

    const head = h(
      'div',
      { class: 'follow-head' },
      h('h2', { class: 'panel__title', text: k.label }),
      k.estimate ? estimateBadge(deactivated()) : null,
    )
    const note = k.estimate
      ? h('p', { class: 'muted', text: L(
          `${deactivated()}. 내보내기만으로는 상대가 맞팔하지 않은 건지, 계정을 비활성화해 목록에서 빠진 건지 구분할 수 없어요.`,
          `${deactivated()}. From the export alone, you can't tell whether someone doesn't follow you back or deactivated their account and dropped off the list.`,
        ) })
      : null

    if (shown.length === 0) {
      const empty = q
        ? emptyState(L(`"${q}"와 맞는 계정이 없어요`, `No accounts match "${q}"`), L('아이디나 이름 일부만 입력해도 찾을 수 있어요.', 'You can search with part of a username or name.'), button(L('검색 지우기', 'Clear search'), () => { search.value = ''; draw(); search.focus() }))
        : emptyState(...k.empty)
      results.replaceChildren(head, note ?? '', empty)
      return
    }

    const ul = h('ul', { class: 'list', attrs: { 'aria-label': L(`${k.label} 목록`, `${k.label} list`) } })
    let drawn = 0
    const more = button('', () => {
      const first = drawn
      page()
      ;(ul.children[first]?.querySelector('a') as HTMLElement | null)?.focus() // 새로 그린 첫 항목으로 초점을 옮긴다
    })
    more.classList.add('follow-more')
    function page(): void {
      ul.append(...shown.slice(drawn, drawn + PAGE).map((e) => row(e, d.names?.get(e.username))))
      drawn = Math.min(drawn + PAGE, shown.length)
      const rest = shown.length - drawn
      more.textContent = L(`${fmt(Math.min(rest, PAGE))}명 더 보기 (남은 ${fmt(rest)}명)`, `Show ${fmt(Math.min(rest, PAGE))} more (${fmt(rest)} left)`)
      more.hidden = rest === 0
    }
    page()
    results.replaceChildren(head, note ?? '', ul, more)
  }

  el.replaceChildren(
    viewTitle(L('맞팔 현황', 'Follows')),
    h('div', { class: 'follow-seg', attrs: { role: 'radiogroup', 'aria-label': L('목록 고르기', 'Choose a list') } }, ...segButtons),
    h(
      'div',
      { class: 'follow-tools' },
      h('div', { class: 'field' }, h('label', { class: 'field__label', text: L('아이디·이름 검색', 'Search username or name'), attrs: { for: 'follow-search' } }), search),
      h('div', { class: 'field' }, h('label', { class: 'field__label', text: L('정렬', 'Sort'), attrs: { for: 'follow-sort' } }), sort),
    ),
    count,
    live.el,
    h('p', { class: 'muted follow-names-note', text: namesNote() }),
    results,
  )
  draw(false)
}
