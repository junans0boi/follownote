import type { ExportData } from '../parse/types'
import { h, stat, statGrid, viewTitle } from './components'

/** 요약 탭: 아이디, 팔로워 수, 팔로잉 수. (데이터 기간·인사이트는 #18) */
export function renderSummary(el: HTMLElement, d: ExportData): void {
  el.replaceChildren(
    viewTitle('요약'),
    statGrid(
      stat('아이디', d.me.username ? `@${d.me.username}` : null),
      stat('팔로워', d.followers?.length ?? null),
      stat('팔로잉', d.following?.length ?? null),
    ),
    h('p', { class: 'muted', text: '숫자는 내보내기 파일을 만든 시점 기준이에요.' }),
  )
}
