import './ui/style.css'
import { classifyInput } from './input/classify'
import { CorruptZipError, MixedAccountsError, readInputs } from './input/readZip'
import { parseExport } from './parse/export'
import type { ExportData } from './parse/types'
import { button } from './ui/components'
import { inputErrorBox } from './ui/inputError'
import { mountShell, tabFromHash, type Tab } from './ui/shell'
import { mountStart, type StartScreen } from './ui/start'
import { renderSummary } from './ui/views'
import { renderFollow } from './ui/views/follow'
import { renderVanished } from './ui/views/vanished'
import { renderSecurity } from './ui/views/security'
import { renderDm } from './ui/views/dm'
import { prepareCompare, renderCompare } from './ui/views/compare'
import { cardButton } from './ui/card'

// 탭별 화면. 여기에 든 탭만 내비게이션에 보인다. 이후 티켓은 줄을 더한다.
const VIEWS: Partial<Record<Tab, (el: HTMLElement, d: ExportData) => void>> = {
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

function showStart(): void {
  data = null
  shell.hideTabs()
  shell.setAction(null)
  history.replaceState(null, '', location.pathname)
  start = mountStart(shell.content, analyze)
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
    shell.setAction(button('다른 파일 열기', showStart, 'quiet'))
    document.querySelector('.header__action')?.prepend(cardButton(d)) // 결과 카드(#20). setAction(null)이 함께 지운다
    history.replaceState(null, '', '#summary')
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
  const asked = tabFromHash()
  const tab = asked && VIEWS[asked] ? asked : 'summary'
  shell.setTabs(TABS, tab)
  VIEWS[tab]!(shell.content, data)
  shell.content.querySelector<HTMLElement>('.view-title')?.focus()
}

window.addEventListener('hashchange', route)
showStart()
