import './ui/style.css'
import { readInputs } from './input/readZip'
import { parseExport } from './parse/export'
import type { ExportData } from './parse/types'
import { button, errorBox } from './ui/components'
import { mountShell, tabFromHash, type Tab } from './ui/shell'
import { mountStart, type StartScreen } from './ui/start'
import { renderSummary } from './ui/views'
import { renderFollow } from './ui/views/follow'
import { renderVanished } from './ui/views/vanished'

// 탭별 화면. 여기에 든 탭만 내비게이션에 보인다. 이후 티켓은 줄을 더한다.
const VIEWS: Partial<Record<Tab, (el: HTMLElement, d: ExportData) => void>> = {
  summary: renderSummary,
  follow: renderFollow,
  vanished: renderVanished,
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

async function analyze(files: File[]): Promise<void> {
  start.setBusy(true)
  start.setError(null)
  try {
    const { json } = await readInputs(files)
    const d = parseExport(json)
    if (d.followers === null && d.following === null && !d.me.username) {
      start.setError(errorBox('팔로워·팔로잉 정보를 찾지 못했어요', '형식을 JSON으로 골라 받은 내보내기 ZIP을, 압축을 풀지 않은 채로 올려 주세요.'))
      return
    }
    data = d
    shell.setAction(button('다른 파일 열기', showStart, 'quiet'))
    history.replaceState(null, '', '#summary')
    route()
  } catch {
    // shortcut: 오류 종류를 나누지 않는다. 원인별 안내와 "오류 정보 복사"는 #14.
    start.setError(errorBox('파일을 읽지 못했어요', '내려받는 중에 파일이 손상됐을 수 있어요. 다른 브라우저로 다시 내려받은 뒤 올려 주세요.'))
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
