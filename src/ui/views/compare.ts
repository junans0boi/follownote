import { classifyInput } from '../../input/classify'
import { readInputs, type Progress } from '../../input/readZip'
import {
  compareWith,
  InvalidSnapshotError,
  isSafari,
  snapshotFromJson,
  snapshotToJson,
  toSnapshot,
  type Baseline,
  type InvalidSnapshotReason,
  type Snapshot,
} from '../../metrics/compare'
import { parseExport, wantedForCompare } from '../../parse/export'
import type { ExportData, FollowEntry } from '../../parse/types'
import { clearSnapshots, loadLatestSnapshot, saveSnapshot, savingEnabled, setSavingEnabled } from '../../store/snapshots'
import { button, emptyState, errorBox, estimateBadge, fmt, h, list, panel, stat, statGrid, viewTitle } from '../components'
import { inputErrorBox, inputErrorKind } from '../inputError'
import { profileUrl } from './follow'

type SaveStatus = 'saved' | 'off' | 'failed' | 'cleared' | 'no-id'
interface CompareState {
  cur: Snapshot
  zip: Baseline | null
  file: Baseline | null
  saved: Baseline | null
  zipProblem: HTMLElement | null // 이전 ZIP·기록 파일을 쓰지 못한 이유
  fileProblem: HTMLElement | null
  save: SaveStatus
}
let state: CompareState | null = null

const SOURCE: Record<Baseline['source'], string> = { zip: '이전 ZIP', file: '기록 파일', saved: '이 브라우저에 저장된 기록' }
const DEACTIVATED = '비활성화한 계정이 섞여 있을 수 있음'
const RECORD_ERRORS: Record<InvalidSnapshotReason, [string, string]> = {
  'not-json': ['기록 파일을 읽지 못했어요', '내용이 JSON이 아니거나 중간에 잘렸어요. 팔로우노트의 "기록 파일 저장"으로 받은 파일을 골라 주세요.'],
  'not-snapshot': ['팔로우노트 기록 파일이 아니에요', '"기록 파일 저장"으로 받은 follownote-기록-날짜.json 파일을 골라 주세요. 내보내기 ZIP은 "이전 ZIP 선택"으로 올려요.'],
  'newer-version': ['더 새로운 버전에서 만든 기록 파일이에요', '페이지를 새로 고친 뒤 다시 불러와 주세요.'],
  broken: ['기록 파일 내용이 손상됐어요', '파일이 고쳐졌거나 일부가 잘렸을 수 있어요. 다른 기록 파일이나 이전 ZIP으로 비교해 주세요.'],
}

const day = (ms: number): string => (ms ? new Date(ms).toLocaleDateString('ko-KR') : '날짜 없음')
const ymd = (ms: number): string => {
  const d = new Date(ms)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** 이번 분석의 저장 상태 첫값. 아이디가 없으면(내 정보 파일 없음) 계정을 가릴 수 없어 저장하지 않는다. */
export const initialSave = (enabled: boolean, username: string): SaveStatus => (!enabled ? 'off' : username ? 'saved' : 'no-id')

/** "저장된 기록 모두 삭제" 뒤 메모리 상태도 맞춘다. 그대로 두면 지운 기록과 계속 비교한다. */
export function afterClear(s: Pick<CompareState, 'saved' | 'save'>): void {
  s.saved = null
  s.save = 'cleared'
}

/** 이전 ZIP을 현재 ZIP과 같은 스트림 방식으로 읽어 스냅샷으로 만든다(팔로우·내 정보·DM만 푼다). 못 쓰면 원인 안내를 돌려준다. */
async function readPreviousZip(files: File[], onProgress?: Progress): Promise<Baseline | HTMLElement> {
  let names: string[] = []
  let skipped = 0
  let box: HTMLElement
  try {
    const bundle = await readInputs(files, onProgress, wantedForCompare)
    names = bundle.names
    skipped = bundle.skipped
    const kind = classifyInput(names)
    const p = kind === 'instagram-json' ? parseExport(bundle.json, bundle) : null
    if (p && (p.followers || p.following || p.me.username)) return { snapshot: toSnapshot(p), source: 'zip' }
    box = inputErrorBox(kind === 'instagram-json' ? 'no-follow-data' : kind, names, skipped)
  } catch (e) {
    box = inputErrorBox(inputErrorKind(e), names, skipped)
  }
  return h('div', {}, h('h2', { class: 'panel__title', text: '이전 ZIP을 비교에 쓰지 못했어요' }), box)
}

async function readRecordFile(f: File): Promise<Baseline | HTMLElement> {
  try {
    return { snapshot: snapshotFromJson(await f.text()), source: 'file' }
  } catch (e) {
    return errorBox(...RECORD_ERRORS[e instanceof InvalidSnapshotError ? e.reason : 'not-json'])
  }
}

const isBaseline = (x: Baseline | HTMLElement): x is Baseline => !(x instanceof HTMLElement)

/**
 * 분석 직후(화면을 그리기 전)에 부른다. 이전 ZIP(.zip)과 기록 파일(.json)을 읽고, 저장된 기록을 찾은 뒤
 * 설정이 켜져 있으면 이번 스냅샷을 저장한다. 던지지 않는다: 이전 기록 문제로 이번 분석을 막지 않는다.
 */
export async function prepareCompare(d: ExportData, previous: File[], onProgress?: Progress): Promise<void> {
  const cur = toSnapshot(d)
  const zips = previous.filter((f) => !/\.json$/i.test(f.name))
  const record = previous.find((f) => /\.json$/i.test(f.name))
  const zip = zips.length ? await readPreviousZip(zips, onProgress) : null
  const file = record ? await readRecordFile(record) : null

  let saved: Snapshot | null = null
  let save = initialSave(savingEnabled(), cur.username)
  try {
    saved = await loadLatestSnapshot(cur.username, cur.takenAt)
    if (save === 'saved') await saveSnapshot(cur)
  } catch {
    if (save === 'saved') save = 'failed'
  }
  state = {
    cur,
    zip: zip && isBaseline(zip) ? zip : null,
    file: file && isBaseline(file) ? file : null,
    saved: saved && { snapshot: saved, source: 'saved' },
    zipProblem: zip && !isBaseline(zip) ? zip : null,
    fileProblem: file && !isBaseline(file) ? file : null,
    save,
  }
}

/**
 * 이전 기록(이전 ZIP → 기록 파일 → 저장된 기록)에서 대화 ID별 예전 상대 이름을 모은다.
 * 사라진 사람 탭이 "Instagram 사용자"가 되기 전 이름을 보여 주는 데 쓴다. 내 아이디가 다른 기록은 쓰지 않는다.
 */
export function formerPartners(): Map<string, string> {
  const out = new Map<string, string>()
  if (!state) return out
  for (const b of [state.zip, state.file, state.saved]) {
    if (!b || b.snapshot.username !== state.cur.username) continue
    for (const t of b.snapshot.threads ?? []) if (!t.vanished && t.partner && !out.has(t.id)) out.set(t.id, t.partner)
  }
  return out
}

/** 요약 탭이 "지난번보다" 변화를 낼 기준 기록. 비교 탭과 같은 우선순위로 고르고, 비교할 수 없으면 null. */
export function compareBase(): Snapshot | null {
  if (!state) return null
  const c = compareWith(state.cur, [state.zip, state.file, state.saved])
  return c.kind === 'diff' ? c.base.snapshot : null
}

/** "분석할 때마다 기록 저장" 체크박스. 시작 화면과 비교 화면에서 같은 설정(localStorage)을 바꾼다. */
export function saveToggle(): HTMLElement {
  const box = h('input', { attrs: { type: 'checkbox' }, on: { change: () => setSavingEnabled(box.checked) } })
  box.checked = savingEnabled()
  return h('label', { class: 'check' }, box, '분석할 때마다 이 브라우저에 기록 저장')
}

/**
 * 시작 화면의 "이전 기록과 비교" 칸. files()는 고른 이전 ZIP들과 기록 파일을 돌려준다.
 * setDisabled(true)는 분석하는 동안 이 칸의 버튼과 저장 체크박스를 막는다(끝나면 false).
 */
export function previousPicker(): { el: HTMLElement; files: () => File[]; setDisabled: (on: boolean) => void } {
  let zips: File[] = []
  let record: File | null = null
  const zipInput = h('input', { class: 'sr-only', attrs: { type: 'file', accept: '.zip,application/zip', multiple: '', tabindex: '-1', 'aria-hidden': 'true' } })
  const recInput = h('input', { class: 'sr-only', attrs: { type: 'file', accept: '.json,application/json', tabindex: '-1', 'aria-hidden': 'true' } })
  const chosen = h('p', { class: 'muted', attrs: { role: 'status' } })
  const clear = button('고른 파일 빼기', () => { zips = []; record = null; show() }, 'quiet')
  function show(): void {
    const parts = [zips.length ? `이전 ZIP: ${zips.map((f) => f.name).join(', ')}` : '', record ? `기록 파일: ${record.name}` : ''].filter(Boolean)
    chosen.textContent = parts.join(' · ')
    clear.hidden = !parts.length
  }
  zipInput.addEventListener('change', () => { zips = [...(zipInput.files ?? [])]; zipInput.value = ''; show() })
  recInput.addEventListener('change', () => { record = recInput.files?.[0] ?? record; recInput.value = ''; show() })
  show()
  const pickZip = button('이전 ZIP 선택', () => zipInput.click())
  const pickRecord = button('기록 파일 불러오기', () => recInput.click())
  const toggle = saveToggle()
  const el = panel(
    h('h2', { class: 'panel__title', text: '이전 기록과 비교 (선택)' }),
    h('p', { class: 'muted', text: '예전에 받은 내보내기 ZIP이나 저장해 둔 기록 파일을 고른 뒤 이번 ZIP을 올리면, 그동안 바뀐 팔로워와 새로 사라진 대화를 보여줘요. 이 브라우저에 저장된 기록이 있으면 고르지 않아도 돼요.' }),
    h('div', { class: 'compare-actions' }, pickZip, pickRecord, clear),
    zipInput,
    recInput,
    chosen,
    toggle,
  )
  const setDisabled = (on: boolean) => {
    for (const c of [pickZip, pickRecord, clear, toggle.querySelector('input')]) if (c) c.disabled = on
  }
  return { el, files: () => [...zips, ...(record ? [record] : [])], setDisabled }
}

// 맞팔 탭과 같은 행 구조(li.list__row.follow-row)라 같은 스타일을 받는다.
function followRow(e: FollowEntry, dateLabel: string): HTMLLIElement {
  return h(
    'li',
    { class: 'list__row follow-row' },
    h(
      'a',
      { class: 'follow-row__link', attrs: { href: profileUrl(e.username), target: '_blank', rel: 'noopener noreferrer' } },
      h('span', { class: 'follow-row__id', text: `@${e.username}` }),
      h('span', { class: 'sr-only', text: ' (새 탭에서 Instagram 프로필 열기)' }),
    ),
    h('span', { class: 'follow-row__date', text: `${dateLabel} ${day(e.since * 1000)}` }),
  )
}

/** 아이디 목록. 비어 있으면 empty를 보여준다. */
const followList = (items: FollowEntry[], dateLabel: string, label: string, empty: HTMLElement): HTMLElement =>
  items.length ? h('ul', { class: 'list', attrs: { 'aria-label': label } }, ...items.map((e) => followRow(e, dateLabel))) : empty

const head = (title: string, count: number | null, badge?: HTMLElement): HTMLElement =>
  h('div', { class: 'follow-head' }, h('h2', { class: 'panel__title', text: count === null ? title : `${title} ${fmt(count)}명` }), badge ?? null)
const noFollowData = () => emptyState('비교하지 않았어요', '이전 기록이나 이번 내보내기에 팔로워·팔로잉 파일이 없어요. "팔로워 및 팔로잉"을 포함해 받으면 비교할 수 있어요.')

// shortcut: 목록을 한 번에 다 그린다. 2~4주 간격 비교에서는 짧다. 수천 명이 나오는 경우가 보이면 follow.ts처럼 나눠 그린다.
function diffSections(r: Extract<ReturnType<typeof compareWith>, { kind: 'diff' }>): HTMLElement[] {
  const { newFollowers, unfollowed, goneBoth, newlyVanished } = r.diff
  const grid = statGrid(
    stat('새 팔로워', newFollowers?.length ?? null),
    stat('언팔', unfollowed?.length ?? null),
    stat('양쪽에서 함께 사라진 사람', goneBoth?.length ?? null),
    stat('새로 사라진 대화', newlyVanished?.length ?? null),
  )
  grid.classList.add('stat-grid--pastel')
  return [
    grid,
    panel(
      head('새 팔로워', newFollowers?.length ?? null),
      newFollowers
        ? followList(newFollowers, '팔로우한 날', '새 팔로워', emptyState('새 팔로워가 없어요', '지난 기록 이후 나를 새로 팔로우한 계정이 없어요.'))
        : noFollowData(),
    ),
    panel(
      head('언팔', unfollowed?.length ?? null, estimateBadge(DEACTIVATED)),
      h('p', { class: 'muted', text: `${DEACTIVATED}. 지난 기록에서는 나를 팔로우했는데 이번에는 팔로워에 없는 계정이에요. 계정을 비활성화하면 목록에서 빠져 언팔과 구분할 수 없어요.` }),
      h('p', { class: 'muted', text: '아이디를 바꾼 계정은 언팔과 새 팔로워에 동시에 보일 수 있어요. 둘을 짝지어 주지는 않아요.' }),
      unfollowed
        ? followList(unfollowed, '팔로우했던 날', '언팔', emptyState('언팔한 계정이 없어요', '지난 기록의 팔로워가 이번에도 모두 팔로워에 있어요.'))
        : noFollowData(),
    ),
    panel(
      head('양쪽에서 함께 사라진 사람', goneBoth?.length ?? null, estimateBadge('차단 또는 계정 삭제 추정')),
      h('p', { class: 'muted', text: '지난 기록에서 팔로워와 팔로잉에 모두 있었는데 이번에는 둘 다에서 빠진 계정이에요. 차단 또는 계정 삭제로 추정해요. 비활성화한 경우와는 구분할 수 없어요.' }),
      goneBoth
        ? followList(goneBoth, '팔로우했던 날', '양쪽에서 함께 사라진 사람', emptyState('양쪽에서 함께 사라진 사람이 없어요'))
        : noFollowData(),
    ),
    panel(
      head('새로 사라진 대화', newlyVanished?.length ?? null, estimateBadge('차단했거나 계정을 삭제·비활성화한 사람 (구분 불가)')),
      h('p', { class: 'muted', text: '지난 기록에서는 상대 이름이 보였는데 이번에는 "Instagram 사용자"로 바뀐 1:1 대화예요. 지난 기록의 표시 이름을 보여줘요. 최근 메시지는 사라진 사람 탭에서 볼 수 있어요.' }),
      newlyVanished
        ? list(newlyVanished, (t) => h('span', { text: t.partner }), { label: '새로 사라진 대화', empty: emptyState('새로 사라진 대화가 없어요') })
        : emptyState('비교하지 않았어요', '이전 기록이나 이번 내보내기에 메시지가 없어요. "메시지"를 포함해 받으면 비교할 수 있어요.'),
    ),
  ]
}

/** 비교 탭: 이전 기록과 바뀐 것, 그리고 기록 저장·불러오기·삭제. */
export function renderCompare(el: HTMLElement, d: ExportData): void {
  const title = viewTitle('비교')
  if (!state) return el.replaceChildren(title, emptyState('비교할 데이터가 없어요', '내보내기를 다시 올려 주세요.'))
  const s = state
  const r = compareWith(s.cur, [s.zip, s.file, s.saved])

  let body: HTMLElement[]
  if (r.kind === 'none')
    body = [
      emptyState(
        '비교할 이전 기록이 없어요',
        '첫 분석이라 비교할 기록이 없어요. 2~4주 뒤에 다시 받아 오세요. 지금 비교하려면 둘 중 하나를 쓰면 돼요.',
        h(
          'ol',
          { class: 'steps' },
          h('li', { text: '이전 ZIP: "다른 파일 열기"를 누르고 "이전 ZIP 선택"으로 예전에 받은 내보내기 ZIP을 고른 뒤 이번 ZIP을 올려요.' }),
          h('li', { text: '기록 파일: 아래 "기록 파일 불러오기"로 예전에 저장해 둔 기록 파일을 골라요.' }),
        ),
      ),
    ]
  else if (r.kind === 'newer-base')
    body = [
      emptyState(
        '비교하지 않았어요',
        `이전 기록이 이번 것보다 최근이에요. 파일을 바꿔 골랐는지 확인해 주세요. ${SOURCE[r.base.source]}은 ${day(r.base.snapshot.takenAt)}, 이번 내보내기는 ${day(s.cur.takenAt)}에 내보낸 것이에요. 예전 것을 "이전 ZIP 선택"이나 "기록 파일 불러오기"로 골라 주세요.`,
      ),
    ]
  else if (r.kind === 'other-account')
    body = [
      emptyState(
        '다른 계정의 기록이라 비교하지 않았어요',
        `${SOURCE[r.base.source]}은 @${r.base.snapshot.username || '(아이디 없음)'}, 이번 내보내기는 @${s.cur.username || '(아이디 없음)'} 계정이에요. 같은 계정의 이전 ZIP이나 기록 파일로 비교해 주세요.`,
      ),
    ]
  else
    body = [
      h('p', { class: 'muted', text: `${SOURCE[r.base.source]}(${day(r.base.snapshot.takenAt)} 내보내기)과 이번 내보내기(${day(s.cur.takenAt)})를 비교했어요.` }),
      ...diffSections(r),
    ]

  const problems = [s.zipProblem, s.fileProblem].filter((x) => x !== null)
  // 처음 보일 때만 alert로 읽힌다. 탭을 다시 열어 다시 그릴 때는 role을 떼어 같은 안내를 거듭 읽지 않게 한다.
  for (const p of problems) if (p.dataset.shown) for (const a of [p, ...p.querySelectorAll('[role="alert"]')]) a.removeAttribute('role')
  el.replaceChildren(title, ...problems, ...body, recordPanel(el, d, s))
  for (const p of problems) p.dataset.shown = '1'
}

function recordPanel(el: HTMLElement, d: ExportData, s: CompareState): HTMLElement {
  const STATUS: Record<SaveStatus, string> = {
    saved: '이번 분석을 이 브라우저에 기록했어요. 다음에 분석하면 이 기록과 비교해요.',
    off: '기록 저장이 꺼져 있어 이번 분석은 저장하지 않았어요.',
    failed: '이 브라우저에 기록을 저장하지 못했어요. "기록 파일 저장"으로 파일을 받아 두세요.',
    cleared: '저장된 기록을 모두 삭제했어요.',
    'no-id': '내 정보 파일이 없어 어느 계정인지 알 수 없어서 이번 분석은 저장하지 않았어요.',
  }
  const status = h('p', { class: 'muted', text: STATUS[s.save], attrs: { role: 'status' } })

  const download = () => {
    const url = URL.createObjectURL(new Blob([snapshotToJson(s.cur)], { type: 'application/json' }))
    h('a', { attrs: { href: url, download: `follownote-기록-${ymd(s.cur.takenAt || Date.now())}.json` } }).click()
    setTimeout(() => URL.revokeObjectURL(url), 10_000) // 바로 해제하면 Safari에서 내려받기가 끊긴다
  }

  const recInput = h('input', { class: 'sr-only', attrs: { type: 'file', accept: '.json,application/json', tabindex: '-1', 'aria-hidden': 'true' } })
  recInput.addEventListener('change', async () => {
    const f = recInput.files?.[0]
    recInput.value = ''
    if (!f) return
    const got = await readRecordFile(f)
    s.file = isBaseline(got) ? got : s.file
    s.fileProblem = isBaseline(got) ? null : got
    renderCompare(el, d)
    el.querySelector<HTMLElement>('.view-title')?.focus()
  })

  // 삭제 확인: 무엇을 지우는지 밝히고, 취소에 먼저 초점을 둔다. Escape는 dialog 기본 동작으로 닫힌다.
  const trigger = button('저장된 기록 모두 삭제', () => dialog.showModal(), 'quiet')
  const cancel = button('취소', () => dialog.close())
  cancel.autofocus = true
  const confirm = button('기록 모두 삭제', async () => {
    dialog.close()
    try {
      await clearSnapshots()
      afterClear(s)
      renderCompare(el, d)
      el.querySelector<HTMLElement>('.view-title')?.focus()
    } catch {
      status.textContent = '기록을 삭제하지 못했어요. 브라우저 설정에서 이 사이트 데이터를 지울 수 있어요.'
    }
  })
  confirm.classList.add('btn--danger')
  const dialog = h(
    'dialog',
    { class: 'confirm', attrs: { 'aria-labelledby': 'confirm-title', 'aria-describedby': 'confirm-desc' }, on: { close: () => trigger.isConnected && trigger.focus() } },
    h('h2', { class: 'panel__title', text: '이 브라우저에 저장된 기록을 모두 삭제할까요?', attrs: { id: 'confirm-title' } }),
    h('p', { text: '모든 계정의 비교 기록이 지워지고 되돌릴 수 없어요. 내려받은 기록 파일은 지워지지 않아요.', attrs: { id: 'confirm-desc' } }),
    h('div', { class: 'compare-actions' }, cancel, confirm),
  )

  return panel(
    h('h2', { class: 'panel__title', text: '기록' }),
    status,
    h('p', { class: 'muted', text: '기록에는 팔로워·팔로잉 아이디와 날짜, 1:1 대화의 상대 표시 이름만 담기고 DM 내용은 담기지 않아요. 기록은 이 기기 밖으로 나가지 않아요.' }),
    isSafari(navigator.userAgent)
      ? h('p', { class: 'muted', text: 'Safari는 7일 동안 쓰지 않은 사이트의 기록을 지울 수 있어요. 다음 비교를 위해 "기록 파일 저장"으로 파일을 받아 두세요.' })
      : null,
    h(
      'div',
      { class: 'compare-actions' },
      button('기록 파일 저장', download),
      s.zip ? null : button('기록 파일 불러오기', () => recInput.click()),
      trigger,
    ),
    recInput,
    saveToggle(),
    dialog,
  )
}
