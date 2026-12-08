import './ui/style.css'
import { classifyInput } from './input/classify'
import { CorruptZipError, MixedAccountsError, readInputs } from './input/readZip'
import { parseExport } from './parse/export'
import type { ExportData } from './parse/types'
import { button } from './ui/components'
import { inputErrorBox } from './ui/inputError'
import { mountShell, parseHash, type Tab } from './ui/shell'
import { mountStart, type StartScreen } from './ui/start'
import { renderSummary } from './ui/views'
import { renderFollow } from './ui/views/follow'
import { renderVanished } from './ui/views/vanished'
import { renderSecurity } from './ui/views/security'
import { renderDm } from './ui/views/dm'
import { prepareCompare, renderCompare } from './ui/views/compare'
import { cardButton } from './ui/card'

// 탭별 화면. 여기에 든 탭만 내비게이션에 보인다. 이후 티켓은 줄을 더한다.
// sub는 '#dm/대화ID' 같은 하위 주소. 하위 주소를 다루는 화면은 같은 탭 안에서 주소가 바뀔 때 부를 함수를 돌려준다.
type View = (el: HTMLElement, d: ExportData, sub: string | null) => void | ((sub: string | null) => void)
const VIEWS: Partial<Record<Tab, View>> = {
  summary: renderSummary,
  follow: renderFollow,
  vanished: renderVanished,
  dm: renderDm,
  security: renderSecurity,
  compare: renderCompare,
}
const TABS = Object.keys(VIEWS) as Tab[]

const shell = mountShell(document.getElementById('app')!)
let data: ExportData | null = null
let start: StartScreen
let shown: { tab: Tab; update?: (sub: string | null) => void } | null = null

/** 시작 화면. focus면 제목으로 초점을 옮긴다(누른 버튼이 사라져도 초점을 잃지 않게). */
function showStart(focus = false): void {
  data = null
  shown = null
  shell.hideTabs()
  shell.setAction(null)
  history.replaceState(null, '', location.pathname)
  start = mountStart(shell.content, analyze)
  if (focus) shell.content.querySelector<HTMLElement>('.start__title')?.focus()
}

async function analyze(files: File[], previous: File[] = []): Promise<void> {
  start.setBusy(true)
  start.setError(null)
  let names: string[] = []
  try {
    const bundle = await readInputs(files, (read, total) => start.setProgress(total ? read / total : 1))
    names = bundle.names
    const kind = classifyInput(names)
    if (kind !== 'instagram-json') return start.setError(inputErrorBox(kind, names))
    const d = parseExport(bundle.json)
    if (d.followers === null && d.following === null && !d.me.username) return start.setError(inputErrorBox('no-follow-data', names))
    await prepareCompare(d, previous, (read, total) => start.setProgress(total ? read / total : 1))
    data = d
    shell.setAction(button('다른 파일 열기', () => showStart(true), 'quiet'))
    document.querySelector('.header__action')?.prepend(cardButton(d)) // 결과 카드(#20). setAction(null)이 함께 지운다
    history.pushState(null, '', '#summary') // 첫 탭에서 뒤로 가면 시작 화면으로 돌아온다(route)
    route()
  } catch (e) {
    const kind = e instanceof MixedAccountsError ? 'mixed-accounts' : e instanceof CorruptZipError ? 'corrupt-zip' : 'read-failed'
    start.setError(inputErrorBox(kind, names))
  } finally {
    start.setBusy(false)
  }
}

function route(): void {
  if (!data) return
  // 해시가 비면 첫 탭에서 뒤로 간 것이다. 결과는 메모리에만 있으니 버리고 시작 화면을 보인다
  if (!location.hash) return showStart(true)
  const asked = parseHash(location.hash)
  const tab = asked && VIEWS[asked.tab] ? asked.tab : 'summary'
  const sub = asked?.tab === tab ? asked.sub : null
  if (shown?.tab === tab && shown.update) return shown.update(sub) // 같은 탭 안 이동(DM 목록 ↔ 상세)은 화면이 상태를 지킨 채 바꾼다
  shell.setTabs(TABS, tab)
  const update = VIEWS[tab]!(shell.content, data, sub)
  shown = { tab, update: typeof update === 'function' ? update : undefined }
  if (!sub) shell.content.querySelector<HTMLElement>('.view-title')?.focus()
}

window.addEventListener('hashchange', route)
showStart()
