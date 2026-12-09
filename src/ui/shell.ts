import { h } from './components'

export type Tab = 'summary' | 'follow' | 'vanished' | 'dm' | 'security' | 'compare'

export const TAB_LABELS: Record<Tab, string> = {
  summary: '요약',
  follow: '맞팔',
  vanished: '사라진 사람',
  dm: 'DM 관계',
  security: '보안',
  compare: '비교',
}

export interface Shell {
  /** 화면 본문. 시작 화면이나 탭 화면을 여기에 그린다. */
  content: HTMLElement
  /** 탭 내비게이션을 보이고 현재 탭을 표시한다. tabs에 든 탭만 보인다(아직 없는 탭은 숨김). 문서 제목도 탭 이름으로 바꾼다. */
  setTabs(tabs: Tab[], current: Tab): void
  /** 탭 내비게이션을 숨긴다 (시작 화면). */
  hideTabs(): void
  /** 머리글 오른쪽에 둘 동작(예: "다른 파일 열기"). null이면 비운다. */
  setAction(el: HTMLElement | null): void
}

/** 해시를 탭과 하위 주소로 나눈다. '#dm/대화ID' → { tab: 'dm', sub: '대화ID' }. 모르는 탭이면 null. */
export function parseHash(hash: string): { tab: Tab; sub: string | null } | null {
  const [t, ...rest] = hash.replace(/^#/, '').split('/')
  if (!Object.hasOwn(TAB_LABELS, t)) return null
  let sub: string | null = null
  try {
    sub = rest.length ? decodeURIComponent(rest.join('/')) || null : null
  } catch {
    // 잘못된 %인코딩은 하위 주소 없이 탭만 연다
  }
  return { tab: t as Tab, sub }
}

/** 현재 주소의 해시에서 탭을 읽는다('#dm/…'도 dm). 모르는 값이면 null. */
export function tabFromHash(hash = location.hash): Tab | null {
  return parseHash(hash)?.tab ?? null
}

/** 탭 하위 주소의 해시. subHash('dm', id) → '#dm/…' */
export const subHash = (tab: Tab, sub: string): string => `#${tab}/${encodeURIComponent(sub)}`

/** 앱 틀: 머리글, 탭 내비게이션(#summary 등 해시 링크), 본문, 바닥글. */
export function mountShell(root: HTMLElement): Shell {
  const action = h('div', { class: 'header__action' })
  const tabList = h('ul', { class: 'tabs__list' })
  const nav = h('nav', { class: 'tabs', attrs: { 'aria-label': '분석 화면' } }, tabList)
  nav.hidden = true
  // 탭 줄이 넘칠 때만 오른쪽 끝을 흐리게 해 더 있음을 보인다. 끝까지 넘기면 흐림을 뗀다
  const markOverflow = () => tabList.classList.toggle('tabs__list--more', tabList.scrollLeft + tabList.clientWidth < tabList.scrollWidth - 1)
  tabList.addEventListener('scroll', markOverflow, { passive: true })
  window.addEventListener('resize', markOverflow)
  const content = h('main', { class: 'content', attrs: { id: 'main', tabindex: '-1' } })

  root.replaceChildren(
    h('a', { class: 'skip-link', text: '본문으로 건너뛰기', attrs: { href: '#main' }, on: { click: (e) => { e.preventDefault(); content.focus() } } }),
    h(
      'header',
      { class: 'header' },
      h('div', { class: 'header__inner' }, h('p', { class: 'brand' }, h('span', { class: 'brand__name', text: '팔로우노트' }), h('span', { class: 'brand__tag', text: 'for Instagram' })), action),
      nav,
    ),
    content,
    h('footer', { class: 'footer' }, h('p', { text: 'Meta·Instagram과 무관한 독립 도구' }), h('p', { text: '분석은 이 브라우저 안에서만 하고, 데이터를 어디에도 보내지 않습니다.' })),
  )

  return {
    content,
    setTabs(tabs, current) {
      tabList.replaceChildren(
        ...tabs.map((t) =>
          h('li', {}, h('a', { class: 'tabs__link', text: TAB_LABELS[t], attrs: { href: `#${t}`, ...(t === current ? { 'aria-current': 'page' } : {}) } })),
        ),
      )
      nav.hidden = false
      document.body.dataset.tab = current // 요약 탭만 머리글을 파랗게 칠한다(style.css)
      markOverflow()
      document.title = `${TAB_LABELS[current]} · 팔로우노트`
    },
    hideTabs() {
      nav.hidden = true
      document.body.dataset.tab = 'start' // 시작 화면도 요약처럼 머리글을 파랗게 칠한다
      document.title = '팔로우노트'
    },
    setAction(el) {
      action.replaceChildren(...(el ? [el] : []))
    },
  }
}
