import './ui/style.css'
import { detectLang, L, lang, setLang } from './i18n'
import { classifyInput } from './input/classify'
import { readInputs } from './input/readZip'
import { parseExport } from './parse/export'
import type { ExportData } from './parse/types'
import { button, h, panel } from './ui/components'
import { inputErrorBox, inputErrorKind } from './ui/inputError'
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

setLang(detectLang())
let shell = mountShell(document.getElementById('app')!, switchLang)
let data: ExportData | null = null
let start: StartScreen
let shown: { tab: Tab; update?: (sub: string | null) => void } | null = null

/**
 * 시작 화면. focus면 제목으로 초점을 옮긴다(누른 버튼이 사라져도 초점을 잃지 않게).
 * keep이면 결과를 버리지 않고 "결과로 돌아가기"를 보인다(아이폰에서 가장자리를 밀어 뒤로 간 경우).
 */
function showStart(focus = false, keep = false): void {
  if (!keep) data = null
  shown = null
  shell.hideTabs()
  shell.setAction(null)
  history.replaceState(null, '', location.pathname)
  start = mountStart(shell.content, analyze)
  const note = data ? resumeNote() : null
  if (note) shell.content.querySelector('.dropzone')?.before(note)
  if (focus) shell.content.querySelector<HTMLElement>('.start__title')?.focus()
}

function resumeNote(): HTMLElement {
  return panel(
    h('p', { text: L('방금 본 분석 결과가 아직 남아 있어요.', 'Your last results are still here.') }),
    button(L('결과로 돌아가기', 'Back to results'), () => {
      history.pushState(null, '', '#summary')
      route()
    }),
  )
}

// 결과는 메모리에만 둔다. 새로 고침이나 Safari가 탭을 다시 열면 사라지니, 결과 주소로 열렸을 때 이유를 알린다
function reloadNote(): HTMLElement {
  return panel(
    h('p', { text: L('페이지가 다시 열려 분석 결과가 지워졌어요. 결과는 이 기기 메모리에만 두고 어디에도 저장하지 않기 때문이에요. ZIP을 다시 골라 주세요.', 'The page was reopened, so the results are gone. They only ever lived in this tab’s memory and were never saved anywhere. Please pick your ZIP again.') }),
  )
}

async function analyze(files: File[], previous: File[] = []): Promise<void> {
  start.setBusy(true)
  start.setError(null)
  let names: string[] = []
  let skipped = 0
  try {
    const bundle = await readInputs(files, (read, total) => start.setProgress(total ? read / total : 1))
    names = bundle.names
    skipped = bundle.skipped
    const kind = classifyInput(names)
    if (kind !== 'instagram-json') return start.setError(inputErrorBox(kind, names, skipped))
    const d = parseExport(bundle.json, bundle)
    if (d.followers === null && d.following === null && !d.me.username) return start.setError(inputErrorBox('no-follow-data', names, skipped))
    await prepareCompare(d, previous, (read, total) => start.setProgress(total ? read / total : 1))
    data = d
    history.pushState(null, '', '#summary') // 첫 탭에서 뒤로 가면 시작 화면으로 돌아온다(route)
    route()
  } catch (e) {
    start.setError(inputErrorBox(inputErrorKind(e), names, skipped))
  } finally {
    start.setBusy(false)
  }
}

function route(): void {
  if (!data) return
  // 해시가 비면 첫 탭에서 뒤로 간 것이다. 실수로 민 경우가 많으니 결과는 지키고 돌아갈 버튼을 보인다
  if (!location.hash) return showStart(true, true)
  const asked = parseHash(location.hash)
  const tab = asked && VIEWS[asked.tab] ? asked.tab : 'summary'
  const sub = asked?.tab === tab ? asked.sub : null
  if (shown?.tab === tab && shown.update) return shown.update(sub) // 같은 탭 안 이동(DM 목록 ↔ 상세)은 화면이 상태를 지킨 채 바꾼다
  if (!shown) {
    // 시작 화면에서 결과로 넘어올 때 머리글 단추를 단다
    shell.setAction(button(L('다른 파일 열기', 'New file'), () => showStart(true), 'quiet'))
    document.querySelector('.header__action')?.prepend(cardButton(data)) // 결과 카드(#20). setAction(null)이 함께 지운다
  }
  shell.setTabs(TABS, tab)
  const update = VIEWS[tab]!(shell.content, data, sub)
  shown = { tab, update: typeof update === 'function' ? update : undefined }
  if (!sub) shell.content.querySelector<HTMLElement>('.view-title')?.focus()
}

/** 언어를 바꾸고 틀과 지금 화면을 다시 그린다. 분석 결과(data)는 그대로 둔다. */
function switchLang(): void {
  setLang(lang === 'ko' ? 'en' : 'ko', true)
  const onStart = !shown
  shell = mountShell(document.getElementById('app')!, switchLang)
  shown = null
  if (onStart) showStart(false, true)
  else route()
  document.querySelector<HTMLElement>('.lang-switch')?.focus() // 다시 그려도 초점을 언어 버튼에 둔다
}

window.addEventListener('hashchange', route)
const openedOnResult = parseHash(location.hash) !== null
showStart()
if (openedOnResult) shell.content.querySelector('.dropzone')?.before(reloadNote())
