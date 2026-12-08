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
  /** 탭 내비게이션을 보이고 현재 탭을 표시한다. tabs에 든 탭만 보인다(아직 없는 탭은 숨김). */
  setTabs(tabs: Tab[], current: Tab): void
  /** 탭 내비게이션을 숨긴다 (시작 화면). */
  hideTabs(): void
  /** 머리글 오른쪽에 둘 동작(예: "다른 파일 열기"). null이면 비운다. */
  setAction(el: HTMLElement | null): void
}

/** 현재 주소의 해시에서 탭을 읽는다. 모르는 값이면 null. */
export function tabFromHash(hash = location.hash): Tab | null {
  const t = hash.replace(/^#/, '')
  return t in TAB_LABELS ? (t as Tab) : null
}

/** 앱 틀: 머리글, 탭 내비게이션(#summary 등 해시 링크), 본문, 바닥글. */
export function mountShell(root: HTMLElement): Shell {
  const action = h('div', { class: 'header__action' })
  const tabList = h('ul', { class: 'tabs__list' })
  const nav = h('nav', { class: 'tabs', attrs: { 'aria-label': '분석 화면' } }, tabList)
  nav.hidden = true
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
    },
    hideTabs() {
      nav.hidden = true
    },
    setAction(el) {
      action.replaceChildren(...(el ? [el] : []))
    },
  }
}
