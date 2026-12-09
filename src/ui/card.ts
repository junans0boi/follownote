import { L } from '../i18n'
import { cardAlt, cardData, cardLines, topPartner, type CardData } from '../metrics/card'
import type { ExportData } from '../parse/types'
import { button, emptyState, errorBox, h } from './components'

// 결과 카드(#20): 숫자 위주 9:16 PNG. 그림은 이 브라우저 안에서만 만들고 외부 자원(이미지·글꼴)을 읽지 않는다.
export const CARD_W = 1080
export const CARD_H = 1920
const FILE_NAME = 'follownote-card.png'

/** 디자인 토큰(style.css :root)을 그대로 Canvas에 쓴다. */
const token = (name: string): string => getComputedStyle(document.documentElement).getPropertyValue(name).trim()

/** 카드를 canvas에 그린다. 데이터가 없는 항목은 cardLines에서 이미 빠져 있다. */
export function drawCard(canvas: HTMLCanvasElement, c: CardData): void {
  canvas.width = CARD_W
  canvas.height = CARD_H
  const ctx = canvas.getContext('2d')!
  const font = token('--font-sans')
  const color = { canvas: token('--color-canvas'), text: token('--color-text'), muted: token('--color-muted'), onPastel: token('--on-pastel-muted') }
  // 요약 화면의 파스텔 칸과 같은 색을 차례로 쓴다
  const pastels = ['--pastel-blue', '--pastel-mint', '--pastel-peach', '--pastel-lemon'].map(token)
  const M = 96 // 좌우 여백
  const W = CARD_W - 2 * M
  const text = (s: string, x: number, y: number, size: number, weight: number, fill: string, align: CanvasTextAlign = 'left') => {
    ctx.font = `${weight} ${size}px ${font}`
    ctx.fillStyle = fill
    ctx.textAlign = align
    ctx.fillText(s, x, y, W - 2 * 56) // 긴 이름은 폭에 맞춰 눌린다
  }

  ctx.fillStyle = color.canvas
  ctx.fillRect(0, 0, CARD_W, CARD_H)

  // 머리: 제품명
  text(L('팔로우노트', 'FollowNote'), M, 248, 72, 900, color.text)
  text('for Instagram', M, 312, 36, 700, color.muted)

  // 지표 칸: 이름표 / 큰 숫자 / 보조 설명
  const lines = cardLines(c)
  const PH = 300
  const GAP = 32 // 4줄(이름 포함)이어도 400~1696 안에 들어가 바닥글(1760~)과 겹치지 않는다
  let y = Math.max(400, (CARD_H - lines.length * PH - (lines.length - 1) * GAP) / 2)
  lines.forEach((l, i) => {
    ctx.fillStyle = pastels[i % pastels.length]
    ctx.beginPath()
    ctx.roundRect(M, y, W, PH, 48)
    ctx.fill()
    text(l.label, M + 56, y + 84, 40, 700, color.onPastel)
    text(l.value, M + 56, y + 204, l.value.length > 8 ? 88 : 128, 900, color.text)
    if (l.note) text(l.note, M + 56, y + 262, 34, 600, color.onPastel)
    y += PH + GAP
  })

  text(L('Instagram 내보내기 파일을 이 기기에서만 분석했어요', 'Instagram export analyzed only on this device'), CARD_W / 2, CARD_H - 160, 30, 600, color.muted, 'center')
  text(L('Meta·Instagram과 무관', 'Not affiliated with Meta or Instagram'), CARD_W / 2, CARD_H - 110, 30, 600, color.muted, 'center')
}

const toPng = (canvas: HTMLCanvasElement): Promise<Blob | null> => new Promise((r) => canvas.toBlob(r, 'image/png'))

/** 파일 공유를 지원하면 공유 시트(아이폰: 사진 앱 저장·스토리), 아니면 PNG 내려받기. */
async function savePng(blob: Blob, url: string): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const file = new File([blob], FILE_NAME, { type: 'image/png' })
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] })
      return 'shared'
    } catch (e) {
      if ((e as DOMException).name === 'AbortError') return 'cancelled'
      // 공유가 막히면(권한 등) 내려받기로 넘어간다
    }
  }
  const a = h('a', { attrs: { href: url, download: FILE_NAME } })
  document.body.append(a)
  a.click()
  a.remove()
  return 'downloaded'
}

/** 머리글에 붙일 "결과 카드 만들기" 버튼. 누르면 미리보기·옵션·저장이 든 대화상자를 연다. */
export function cardButton(d: ExportData): HTMLButtonElement {
  const btn = button(L('결과 카드 만들기', 'Result card'), () => openCardDialog(d, btn), 'quiet')
  return btn
}

function openCardDialog(d: ExportData, trigger: HTMLElement): void {
  const canvas = document.createElement('canvas')
  const partner = topPartner(d)
  let showPartner = false
  let blob: Blob | null = null
  let url = ''

  const img = h('img', { class: 'card-dialog__preview', attrs: { width: String(CARD_W), height: String(CARD_H), alt: '' } })
  const status = h('p', { class: 'card-dialog__status', attrs: { role: 'status' } })
  const warning = h('p', { class: 'card-dialog__warning', attrs: { 'aria-live': 'polite' } })
  const save = button(L('PNG 저장', 'Save PNG'), () => void onSave(), 'primary')
  const close = button(L('닫기', 'Close'), () => dialog.close(), 'secondary')
  const body = h('div', { class: 'card-dialog__body' })

  const option = partner
    ? h(
        'label',
        { class: 'card-dialog__option' },
        h('input', {
          attrs: { type: 'checkbox' },
          on: {
            change: (e) => {
              showPartner = (e.target as HTMLInputElement).checked
              warning.textContent = showPartner ? L('다른 사람 이름이 이미지에 들어가요. 공유하기 전에 한 번 더 확인하세요.', "Someone else's name will be in the image. Check it again before you share.") : ''
              void render()
            },
          },
        }),
        L('가장 많이 대화한 상대 이름 넣기', 'Include the name of the person you talk to most'),
      )
    : null

  async function render(): Promise<void> {
    const c = cardData(d, { showPartner })
    if (!cardLines(c).length) {
      body.replaceChildren(
        emptyState(
          L('카드에 넣을 숫자가 없어요', 'No numbers for a card yet'),
          L('팔로워·팔로잉 목록이나 메시지가 든 내보내기를 올리면 카드를 만들 수 있어요.', 'Upload an export with your followers and following lists or messages to make a card.'),
        ),
      )
      save.hidden = true
      return
    }
    save.setAttribute('aria-disabled', 'true') // disabled는 초점을 빼앗아 대화상자 밖으로 떨어뜨린다
    drawCard(canvas, c)
    const next = await toPng(canvas)
    if (!next) {
      body.replaceChildren(
        errorBox(
          L('이미지를 만들지 못했어요', "Couldn't make the image"),
          L('브라우저 메모리가 부족할 수 있어요. 다른 탭을 닫고 다시 열어 보세요.', 'Your browser may be low on memory. Close other tabs and open this again.'),
        ),
      )
      return
    }
    if (url) URL.revokeObjectURL(url)
    blob = next
    url = URL.createObjectURL(blob)
    img.src = url
    img.alt = cardAlt(c)
    save.setAttribute('aria-disabled', 'false')
  }

  async function onSave(): Promise<void> {
    if (!blob || save.getAttribute('aria-disabled') === 'true') return
    const r = await savePng(blob, url)
    status.textContent = r === 'shared' ? L('공유했어요.', 'Shared.') : r === 'downloaded' ? L(`${FILE_NAME} 파일을 내려받았어요.`, `Downloaded ${FILE_NAME}.`) : ''
  }

  body.replaceChildren(img, ...(option ? [option, warning] : []))
  const title = h('h2', { class: 'card-dialog__title', text: L('결과 카드', 'Result card'), attrs: { id: 'card-dialog-title', tabindex: '-1' } })
  const dialog = h(
    'dialog',
    { class: 'card-dialog', attrs: { 'aria-labelledby': 'card-dialog-title' } },
    title,
    h('p', { class: 'muted', text: L('숫자만 담은 이미지예요. 다른 사람 아이디와 이름은 기본으로 넣지 않아요.', "This image has numbers only. Other people's usernames and names are left out by default.") }),
    body,
    status,
    h('div', { class: 'card-dialog__actions' }, save, close),
  )
  // Esc(cancel)와 닫기 버튼 모두 close로 끝난다. 미리보기 주소를 풀고 초점을 버튼으로 돌려준다.
  dialog.addEventListener('close', () => {
    if (url) URL.revokeObjectURL(url)
    dialog.remove()
    trigger.focus()
  })
  document.body.append(dialog)
  dialog.showModal() // 모달: 바깥은 inert라 초점이 안에 갇힌다
  title.focus() // 첫 초점은 제목. 저장 버튼은 그리는 동안 막혀 있다
  void render()
}
