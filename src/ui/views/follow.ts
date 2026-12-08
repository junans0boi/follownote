import { followStatus } from '../../metrics/follow'
import type { ExportData, FollowEntry } from '../../parse/types'
import { button, emptyState, estimateBadge, fmt, h, viewTitle } from '../components'

export type FollowOrder = 'date' | 'name'
type Kind = 'notFollowingBack' | 'fans' | 'mutual'

const PAGE = 200 // 수천 명 목록은 이만큼씩 나눠 그린다
const DEACTIVATED = '비활성화한 계정이 섞여 있을 수 있음'
// 팔로워·팔로잉 파일에는 아이디만 있다. 이름은 다른 파일(친한 친구, 추천 제외 등)에 남은 계정만 보인다.
const NAMES_NOTE = 'Instagram 내보내기의 팔로워·팔로잉 목록에는 아이디만 있어요. 이름은 친한 친구, 숨긴 추천 같은 다른 파일에 남아 있는 계정만 함께 보여요.'

const KINDS: { key: Kind; label: string; date: string; empty: [string, string]; estimate?: boolean }[] = [
  { key: 'notFollowingBack', label: '맞팔 아님', date: '내가 팔로우한 날', empty: ['맞팔 아닌 계정이 없어요', '내가 팔로우하는 계정이 모두 나를 팔로우하고 있어요.'], estimate: true },
  { key: 'fans', label: '나만 받음', date: '상대가 나를 팔로우한 날', empty: ['나만 받는 팔로워가 없어요', '나를 팔로우하는 계정을 모두 나도 팔로우하고 있어요.'] },
  { key: 'mutual', label: '서로 팔로우', date: '내가 팔로우한 날', empty: ['서로 팔로우하는 계정이 없어요', '내가 팔로우하면서 나를 팔로우하는 계정이 아직 없어요.'] },
]

/** 아이디·이름 검색(대소문자·앞의 @ 무시)과 정렬. 날짜순은 최근 먼저. */
export function pickVisible(items: FollowEntry[], query: string, order: FollowOrder, names?: Map<string, string> | null): FollowEntry[] {
  const q = query.trim().replace(/^@/, '').toLowerCase()
  const match = (e: FollowEntry) => e.username.toLowerCase().includes(q) || !!names?.get(e.username)?.toLowerCase().includes(q)
  const hits = q ? items.filter(match) : [...items]
  return hits.sort((a, b) => (order === 'date' && b.since - a.since) || a.username.localeCompare(b.username, 'en'))
}

export const profileUrl = (username: string): string => `https://www.instagram.com/${encodeURIComponent(username)}/`

const day = (since: number): string => (since ? new Date(since * 1000).toLocaleDateString('ko-KR') : '날짜 없음')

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
      h('span', { class: 'sr-only', text: ' (새 탭에서 Instagram 프로필 열기)' }),
    ),
    h('span', { class: 'follow-row__date', text: day(e.since) }),
  )
}

/** 맞팔 탭: 맞팔 아님 / 나만 받음 / 서로 팔로우 세 목록. 검색·정렬·프로필 링크. */
export function renderFollow(el: HTMLElement, d: ExportData): void {
  if (!d.followers || !d.following) {
    el.replaceChildren(
      viewTitle('맞팔 현황'),
      emptyState(
        `${d.followers ? '팔로잉' : '팔로워'} 파일이 내보내기에 없어요`,
        '맞팔을 비교하려면 팔로워와 팔로잉이 모두 필요해요. 내보내기를 받을 때 "팔로워 및 팔로잉" 항목을 포함해 다시 받아 주세요.',
      ),
    )
    return
  }
  const lists = followStatus(d.followers, d.following)
  let kind: Kind = 'notFollowingBack'
  let order: FollowOrder = 'date'

  const segButtons = KINDS.map((k) =>
    h(
      'button',
      { class: 'follow-seg__btn', attrs: { type: 'button', 'aria-pressed': String(k.key === kind) }, on: { click: () => { kind = k.key; draw() } } },
      h('span', { text: k.label }),
      h('span', { class: 'follow-seg__count', text: `${fmt(lists[k.key].length)}명` }),
    ),
  )
  const search = h('input', {
    class: 'field__input',
    attrs: { id: 'follow-search', type: 'search', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', placeholder: '예: mina.k' },
    on: { input: () => draw() },
  })
  const sort = h(
    'select',
    { class: 'field__input', attrs: { id: 'follow-sort' }, on: { change: () => { order = sort.value as FollowOrder; draw() } } },
    h('option', { text: '날짜순 (최근 먼저)', attrs: { value: 'date' } }),
    h('option', { text: '이름순', attrs: { value: 'name' } }),
  )
  const count = h('p', { class: 'muted', attrs: { 'aria-live': 'polite' } })
  const results = h('div', { class: 'follow-results' })

  function draw(): void {
    const k = KINDS.find((x) => x.key === kind)!
    segButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(KINDS[i].key === kind)))
    const all = lists[kind]
    const shown = pickVisible(all, search.value, order, d.names)
    const q = search.value.trim()
    count.textContent = q ? `${k.label} ${fmt(all.length)}명 중 ${fmt(shown.length)}명` : `${k.label} ${fmt(all.length)}명 · 날짜는 ${k.date}`

    const head = h(
      'div',
      { class: 'follow-head' },
      h('h3', { class: 'panel__title', text: k.label }),
      k.estimate ? estimateBadge(DEACTIVATED) : null,
    )
    const note = k.estimate
      ? h('p', { class: 'muted', text: `${DEACTIVATED}. 내보내기만으로는 상대가 맞팔하지 않은 건지, 계정을 비활성화해 목록에서 빠진 건지 구분할 수 없어요.` })
      : null

    if (shown.length === 0) {
      const empty = q
        ? emptyState(`"${q}"와 맞는 계정이 없어요`, '아이디나 이름 일부만 입력해도 찾을 수 있어요.', button('검색 지우기', () => { search.value = ''; draw(); search.focus() }))
        : emptyState(...k.empty)
      results.replaceChildren(head, note ?? '', empty)
      return
    }

    const ul = h('ul', { class: 'list', attrs: { 'aria-label': `${k.label} 목록` } })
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
      more.textContent = `${fmt(Math.min(rest, PAGE))}명 더 보기 (남은 ${fmt(rest)}명)`
      if (rest === 0) more.remove() // .btn의 display가 hidden 속성을 덮으므로 지운다
    }
    page()
    results.replaceChildren(head, note ?? '', ul, ...(drawn < shown.length ? [more] : []))
  }

  el.replaceChildren(
    viewTitle('맞팔 현황'),
    h('div', { class: 'follow-seg', attrs: { role: 'group', 'aria-label': '목록 고르기' } }, ...segButtons),
    h(
      'div',
      { class: 'follow-tools' },
      h('div', { class: 'field' }, h('label', { class: 'field__label', text: '아이디·이름 검색', attrs: { for: 'follow-search' } }), search),
      h('div', { class: 'field' }, h('label', { class: 'field__label', text: '정렬', attrs: { for: 'follow-sort' } }), sort),
    ),
    count,
    h('p', { class: 'muted follow-names-note', text: NAMES_NOTE }),
    results,
  )
  draw()
}
