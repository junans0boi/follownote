// 공용 UI 부품. 모든 화면은 이것으로 DOM을 만든다. 데이터는 textContent로만 넣는다 (HTML 문자열 금지).
import { L, locale } from '../i18n'

type Child = Node | string | number | null | undefined | false
interface Props {
  class?: string
  text?: string
  attrs?: Record<string, string>
  on?: { [K in keyof HTMLElementEventMap]?: (e: HTMLElementEventMap[K]) => void }
}

/** 요소를 만든다. 문자열 자식은 텍스트 노드가 된다. h('p', { class: 'muted' }, '안내', strong) */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag)
  if (props.class) el.className = props.class
  if (props.text !== undefined) el.textContent = props.text
  for (const [k, v] of Object.entries(props.attrs ?? {})) el.setAttribute(k, v)
  for (const [type, fn] of Object.entries(props.on ?? {})) el.addEventListener(type, fn as EventListener)
  for (const c of children) if (c !== null && c !== undefined && c !== false) el.append(typeof c === 'number' ? String(c) : c)
  return el
}

/** 숫자를 한국어 자리 구분으로. 1234 → "1,234" */
export const fmt = (n: number): string => n.toLocaleString(locale())

export type BadgeTone = 'neutral' | 'estimate' | 'unavailable'

/** 작은 표시. 확정할 수 없는 결과에는 estimateBadge, 데이터에 없는 기능에는 unavailableBadge를 쓴다. */
export function badge(text: string, tone: BadgeTone = 'neutral'): HTMLElement {
  return h('span', { class: `badge badge--${tone}`, text })
}

/**
 * "추정" 배지. 차단·탈퇴, 사라진 사람, 언팔 목록 등 데이터로 확정할 수 없는 결과에 반드시 붙인다.
 * reason은 화면 읽기 프로그램과 툴팁에 쓰인다. 근거는 화면에도 글로 함께 보여준다.
 */
export function estimateBadge(reason?: string): HTMLElement {
  const el = badge(L('추정', 'Estimate'), 'estimate')
  if (reason) {
    el.title = reason
    el.append(h('span', { class: 'sr-only', text: ` (${reason})` }))
  }
  return el
}

/** "제공 불가" 배지. 내보내기에 데이터가 없어 어떤 방법으로도 보여줄 수 없는 기능에 붙인다. */
export const unavailableBadge = (): HTMLElement => badge(L('제공 불가', 'Not available'), 'unavailable')

export type ButtonVariant = 'primary' | 'secondary' | 'quiet'

export function button(label: string, onClick: () => void, variant: ButtonVariant = 'secondary'): HTMLButtonElement {
  return h('button', { class: `btn btn--${variant}`, text: label, attrs: { type: 'button' }, on: { click: onClick } })
}

/** 큰 숫자 하나와 이름표. 요약 화면의 지표 칸. value가 null이면 "데이터 없음"을 보여준다. */
export function stat(label: string, value: number | string | null, note?: string): HTMLElement {
  const shown = value === null ? L('데이터 없음', 'No data') : typeof value === 'number' ? fmt(value) : value
  return h(
    'div',
    { class: 'stat' },
    h('dt', { class: 'stat__label', text: label }),
    h('dd', { class: value === null ? 'stat__value stat__value--none' : 'stat__value', text: shown }),
    note ? h('dd', { class: 'stat__note', text: note }) : null,
  )
}

/** stat 여러 개를 감싸는 묶음 (dl). */
export const statGrid = (...stats: HTMLElement[]): HTMLElement => h('dl', { class: 'stat-grid' }, ...stats)

/**
 * 목록 패널. 항목이 없으면 empty를 대신 돌려준다.
 * row는 한 항목의 내용(문자열 또는 노드)을 만든다. 긴 목록의 검색·정렬은 호출하는 쪽에서 items를 걸러 넘긴다.
 */
export function list<T>(items: T[], row: (item: T) => Child, opts: { label: string; empty?: HTMLElement }): HTMLElement {
  if (items.length === 0) return opts.empty ?? emptyState(L('항목이 없어요', 'Nothing here'))
  return h('ul', { class: 'list', attrs: { 'aria-label': opts.label } }, ...items.map((it) => h('li', { class: 'list__row' }, row(it))))
}

/** 빈 상태. 무엇이 없는지(title), 왜인지와 어떻게 하면 되는지(body), 다음 행동(action). */
export function emptyState(title: string, body?: string, action?: HTMLElement): HTMLElement {
  return h('div', { class: 'empty' }, h('p', { class: 'empty__title', text: title }), body ? h('p', { class: 'empty__body', text: body }) : null, action)
}

/**
 * 오류 안내 상자. 사용자를 탓하지 않고, 무슨 일인지(title)와 다시 하는 법(body)을 말한다.
 * actions에는 "다시 고르기", "오류 정보 복사"(#14) 같은 버튼을 넣는다. role=alert라 나타날 때 읽힌다.
 */
export function errorBox(title: string, body: string, ...actions: HTMLElement[]): HTMLElement {
  return h(
    'div',
    { class: 'error', attrs: { role: 'alert' } },
    h('p', { class: 'error__title', text: title, attrs: { tabindex: '-1' } }), // 오류가 나면 여기로 초점을 옮긴다
    h('p', { class: 'error__body', text: body }),
    actions.length ? h('div', { class: 'error__actions' }, ...actions) : null,
  )
}

/** 화면 제목(h1). 탭을 바꾸면 이 제목으로 초점을 옮긴다(tabindex=-1). 패널 제목은 h2, 그 안은 h3. */
export const viewTitle = (text: string): HTMLHeadingElement => h('h1', { class: 'view-title', text, attrs: { tabindex: '-1' } })

/** 테두리가 있는 면. 목록·안내 묶음을 담는다. */
export const panel = (...children: Child[]): HTMLElement => h('section', { class: 'panel' }, ...children)

/** 마지막 호출 뒤 ms 동안 다시 불리지 않으면 한 번 실행한다. */
export function debounce<A extends unknown[]>(fn: (...args: A) => void, ms: number): (...args: A) => void {
  let timer: ReturnType<typeof setTimeout> | undefined
  return (...args) => {
    clearTimeout(timer)
    timer = setTimeout(() => fn(...args), ms)
  }
}

/**
 * 검색 결과 수 같은 알림을 화면 읽기 프로그램에만 전한다(sr-only, role=status).
 * 처음에는 비어 있어 첫 렌더는 읽지 않고, say()는 입력이 300ms 멈춘 뒤 마지막 것만 읽는다. 보이는 글은 호출하는 쪽이 따로 둔다.
 */
export function announcer(): { el: HTMLElement; say: (text: string) => void } {
  const el = h('p', { class: 'sr-only', attrs: { role: 'status' } })
  return { el, say: debounce((text: string) => { el.textContent = text }, 300) }
}

/**
 * DM이 없는 내보내기(threads === null)에서 DM 관련 탭이 보여줄 빈 상태. 메시지까지 포함해 다시 받는 법을 안내한다.
 * skippedLoose(ExportData.dmSkippedLoose)면 대화 파일은 있었지만 낱개라 못 읽은 것이니 ZIP 그대로 올리라고 안내한다.
 */
export function noDmData(skippedLoose = false): HTMLElement {
  if (skippedLoose)
    return emptyState(
      L('DM을 읽지 못했어요', "Couldn't read your DMs"),
      L(
        '낱개 파일로는 DM을 읽을 수 없어요. ZIP을 압축 풀지 말고 그대로 올려 주세요. 대화마다 같은 이름의 파일(message_1.json)이 있어서 폴더 구조가 필요해요.',
        "DMs can't be read from loose files. Upload the ZIP as it is, without unzipping it. Every chat has a file with the same name (message_1.json), so the folder structure is needed.",
      ),
    )
  return emptyState(
    L('DM 데이터 없음', 'No DM data'),
    L('이 내보내기에는 메시지가 들어 있지 않아요. 아래처럼 다시 받아서 올리면 볼 수 있어요.', "This export doesn't include messages. Request it again as shown below and upload it to see them."),
    h(
      'ol',
      { class: 'steps' },
      h('li', { text: L('Instagram 계정 센터에서 "내 정보 다운로드"를 다시 요청합니다.', 'In the Instagram Accounts Center, request "Download your information" again.') }),
      h('li', {}, L('받을 정보에 ', 'Include '), h('strong', { text: L('"메시지"', '"Messages"') }), L('를 포함하고, 형식은 JSON, 기간은 "전체"를 고릅니다.', ', choose JSON as the format and "All time" as the date range.')),
      h('li', { text: L('받은 ZIP을 "다른 파일 열기"로 올립니다.', 'Upload the ZIP you get with "New file".') }),
    ),
  )
}

