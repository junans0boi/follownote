import { vanishedThreads, type VanishedThread } from '../../metrics/vanished'
import type { ExportData } from '../../parse/types'
import { badge, emptyState, estimateBadge, fmt, h, list, noDmData, viewTitle } from '../components'
import { formerPartners } from './compare'

const day = (ms: number): string => (ms ? new Date(ms).toLocaleDateString('ko-KR') : '—')

/** 사라진 사람 탭: 상대가 "Instagram 사용자"로 바뀐 1:1 대화와 미리보기. */
export function renderVanished(el: HTMLElement, d: ExportData): void {
  const title = viewTitle('사라진 사람')
  if (d.threads === null) return el.replaceChildren(title, noDmData(d.dmSkippedLoose))

  const items = vanishedThreads(d.threads, d.me.name)
  const former = formerPartners()
  // 예전 표시 이름 → 아이디. 이번 내보내기의 이름 목록에서 한 명으로만 맞을 때만 쓴다.
  const idOf = new Map<string, string | null>()
  for (const [u, n] of d.names ?? []) idOf.set(n, idOf.has(n) ? null : u)
  const who = (v: VanishedThread) => {
    const name = former.get(v.threadId)
    if (!name) return null
    const id = idOf.get(name)
    return h(
      'p',
      { class: 'vanished__former' },
      h('span', { class: 'vanished__former-name', text: id ? `${name} · @${id}` : name }),
      estimateBadge('이전 기록에서 대화 ID가 같은 대화의 상대 이름이에요'),
    )
  }
  const preview = (v: VanishedThread) =>
    v.preview.map((m) =>
      h(
        'li',
        {},
        h('span', { class: 'vanished__who', text: m.sender === d.me.name ? '나' : '상대' }),
        m.text ?? h('span', { class: 'muted', text: '(텍스트 없음: 사진·공유 등)' }),
      ),
    )
  const row = (v: VanishedThread) =>
    h(
      'div',
      {},
      h(
        'div',
        { class: 'vanished__head' },
        badge(v.box === 'inbox' ? '받은편지함' : '메시지 요청'),
        h('span', { class: 'vanished__meta', text: `${day(v.first)} – ${day(v.last)}` }),
      ),
      who(v),
      h('p', { class: 'vanished__meta', text: `메시지 ${fmt(v.mine + v.theirs)}개 · 나 ${fmt(v.mine)} / 상대 ${fmt(v.theirs)}` }),
      h('ol', { class: 'vanished__preview', attrs: { 'aria-label': '최근 메시지' } }, ...preview(v)),
    )

  el.replaceChildren(
    title,
    h(
      'p',
      { class: 'vanished__lead' },
      '차단했거나 계정을 삭제·비활성화한 사람 (구분 불가)',
      estimateBadge('Instagram은 차단, 계정 삭제, 비활성화를 똑같이 "Instagram 사용자"로 표시해요'),
    ),
    h('p', {
      class: 'muted',
      text: `1:1 대화 ${fmt(items.length)}개에서 상대 이름이 "Instagram 사용자"로 바뀌었어요. 셋 중 무엇인지는 데이터로 구분할 수 없어요. 최근 메시지로 누구였는지 떠올려 보세요.`,
    }),
    h('p', {
      class: 'muted',
      text: former.size
        ? '사라진 계정은 이번 내보내기에 아이디와 이름이 남지 않아요. 이전 기록에서 같은 대화를 찾은 경우 예전 이름을 함께 보여요.'
        : '사라진 계정은 내보내기 어디에도 아이디와 이름이 남지 않아요. 시작 화면에서 이전 ZIP이나 기록 파일을 함께 올리면 예전 이름을 볼 수 있어요.',
    }),
    list(items, row, {
      label: '사라진 사람 대화',
      empty: emptyState('사라진 사람이 없어요', '1:1 대화 중 상대 이름이 "Instagram 사용자"로 바뀐 대화가 없어요.'),
    }),
  )
}
