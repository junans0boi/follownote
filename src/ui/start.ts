import { button, h } from './components'
import { previousPicker } from './views/compare'

export interface StartScreen {
  /** 분석 중 표시(진행 막대)를 켜고 끈다. 켜져 있으면 파일 선택을 막는다(초점을 잃지 않게 aria-disabled로). */
  setBusy(busy: boolean): void
  /** 읽은 바이트 비율(0~1)로 진행 막대를 채운다. 1이면 "분석하는 중"으로 바뀐다. */
  setProgress(ratio: number): void
  /** 드롭존 아래 오류 안내 자리. errorBox(...)를 넣으면 오류 제목으로 초점을 옮기고, null이면 비운다. */
  setError(el: HTMLElement | null): void
}

/**
 * 시작 화면: 드롭존과 파일 선택 버튼, 프라이버시 문구, 내보내기 단계 안내.
 * previous는 "이전 기록과 비교" 칸(#19)에서 고른 이전 ZIP·기록 파일이다.
 */
export function mountStart(root: HTMLElement, onFiles: (current: File[], previous?: File[]) => void): StartScreen {
  const input = h('input', { class: 'sr-only', attrs: { type: 'file', accept: '.zip,.json,application/zip,application/json', multiple: '', tabindex: '-1', 'aria-hidden': 'true' } })
  let busy = false
  const pick = button('ZIP 파일 선택', () => { if (!busy) input.click() }, 'primary')
  const status = h('p', { class: 'dropzone__status', attrs: { role: 'status' } })
  const bar = h('progress', { class: 'dropzone__progress', attrs: { max: '1', value: '0', 'aria-label': '파일 읽기 진행률', hidden: '' } })
  const errorSlot = h('div', { class: 'start__error' })
  const previous = previousPicker()

  const take = (files: FileList | null | undefined) => {
    if (busy || !files || files.length === 0) return
    onFiles([...files], previous.files())
  }
  input.addEventListener('change', () => {
    take(input.files)
    input.value = '' // 같은 파일을 다시 골라도 change가 나도록
  })

  const drop = h(
    'div',
    {
      class: 'dropzone',
      on: {
        dragover: (e) => {
          e.preventDefault()
          drop.classList.add('dropzone--over')
        },
        dragleave: () => drop.classList.remove('dropzone--over'),
        drop: (e) => {
          e.preventDefault()
          drop.classList.remove('dropzone--over')
          take(e.dataTransfer?.files)
        },
      },
    },
    // 터치 기기(pointer: coarse)에서는 CSS가 끌어다 놓기 문구 대신 고르기 문구를 보인다
    h('p', { class: 'dropzone__title dropzone__title--drag', text: '내보내기 ZIP을 여기에 끌어다 놓으세요' }),
    h('p', { class: 'dropzone__title dropzone__title--pick', text: '내보내기 ZIP 파일을 고르세요' }),
    h('p', { class: 'dropzone__hint', text: '또는' }),
    pick,
    input,
    status,
    bar,
  )

  root.replaceChildren(
    h(
      'div',
      { class: 'start' },
      // 요약과 같은 파란 머리(.hero)와 흰 시트(.sheet). 좁은 화면에서는 머리글부터 파랗게 이어진다
      h(
        'section',
        { class: 'hero start__hero' },
        h('h1', { class: 'start__title', text: '내 팔로워와 팔로잉을 이 기기에서 확인하세요', attrs: { tabindex: '-1' } }),
        h('p', { class: 'privacy' }, h('span', { class: 'privacy__dot', attrs: { 'aria-hidden': 'true' } }), '데이터는 이 기기 밖으로 나가지 않습니다'),
        drop,
        errorSlot,
      ),
      h(
        'div',
        { class: 'sheet' },
        h(
          'section',
          { class: 'sheet__head' },
          h('h2', { class: 'sheet__title', text: '내보내기 파일 받는 법' }),
          h(
            'ol',
            { class: 'steps' },
            h('li', { text: 'Instagram 앱의 계정 센터에서 "내 정보 다운로드"를 엽니다.' }),
            h('li', {}, '형식은 ', h('strong', { text: 'JSON' }), ', 기간은 ', h('strong', { text: '"전체"' }), '를 고릅니다.'),
            h('li', {}, '"팔로워 및 팔로잉"을 고릅니다. DM 분석까지 원하면 ', h('strong', { text: '"메시지"' }), '도 함께 고릅니다.'),
            h('li', {}, '준비되면 알림이 옵니다. 다운로드 링크는 ', h('strong', { text: '4일 뒤 만료' }), '되니 그 안에 받아 두세요.'),
          ),
        ),
        previous.el,
      ),
    ),
  )

  return {
    setBusy(on) {
      busy = on
      pick.setAttribute('aria-disabled', String(on))
      previous.setDisabled(on)
      drop.classList.toggle('dropzone--busy', on)
      status.textContent = on ? '파일을 읽는 중이에요' : ''
      bar.hidden = !on
      bar.value = 0
    },
    setProgress(ratio) {
      bar.value = ratio
      const text = ratio >= 1 ? '분석하는 중이에요' : '파일을 읽는 중이에요'
      if (status.textContent !== text) status.textContent = text // 같은 문구를 다시 넣어 화면 읽기가 반복하지 않게
    },
    setError(el) {
      errorSlot.replaceChildren(...(el ? [el] : []))
      el?.querySelector<HTMLElement>('.error__title')?.focus()
    },
  }
}
