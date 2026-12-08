import { diagnostics, type InputKind } from '../input/classify'
import { CorruptZipError, MixedAccountsError, MixedExportsError } from '../input/readZip'
import { button, errorBox, h } from './components'

export type InputErrorKind = Exclude<InputKind, 'instagram-json'> | 'corrupt-zip' | 'mixed-accounts' | 'mixed-exports' | 'no-follow-data' | 'read-failed'

/** readInputs가 던진 오류를 안내 종류로. 모르는 오류는 read-failed. */
export const inputErrorKind = (e: unknown): InputErrorKind =>
  e instanceof MixedAccountsError ? 'mixed-accounts' : e instanceof MixedExportsError ? 'mixed-exports' : e instanceof CorruptZipError ? 'corrupt-zip' : 'read-failed'

// [무슨 일인지, 다시 하는 법]. 사용자를 탓하지 않고 다음 행동을 말한다.
const COPY: Record<InputErrorKind, [string, string]> = {
  'corrupt-zip': [
    'ZIP 파일을 끝까지 읽지 못했어요',
    '내려받는 중에 파일이 잘렸을 수 있어요(안드로이드 NAVER 앱에서 받을 때 알려진 일이에요). Chrome이나 Safari 같은 다른 브라우저로 다시 내려받아 올려 주세요.',
  ],
  'mixed-accounts': ['서로 다른 계정의 파일이 섞여 있어요', '한 번에 한 계정만 분석할 수 있어요. 한 계정의 파일만 골라 다시 올려 주세요.'],
  'mixed-exports': ['다른 날 받은 내보내기가 섞였어요', "한 번에는 같은 날 받은 내보내기만 올려 주세요. 예전 것은 '이전 ZIP 선택'으로 올려 주세요. 그러면 둘을 비교해 보여줘요."],
  'instagram-media': ['사진과 영상만 든 ZIP이에요', '내보내기가 ZIP 여러 개로 나뉘어 왔다면 나머지 ZIP도 함께 올려 주세요. 여러 파일을 한 번에 고를 수 있어요.'],
  'instagram-html': ['HTML 형식으로 받은 파일이에요', '이 앱은 JSON 형식을 읽어요. 내 정보 다운로드에서 형식을 JSON으로 골라 다시 요청해 주세요.'],
  'loose-dm': ['대화 파일은 낱개로는 구분할 수 없어요', '대화마다 같은 이름의 파일이 있어서 폴더 구조가 필요해요. 내보내기 ZIP을 압축을 풀지 않은 채로 올려 주세요.'],
  facebook: ['Facebook 데이터 파일이에요', '계정 센터의 내 정보 다운로드에서 Instagram 계정을 골라 다시 요청해 주세요.'],
  unknown: ['Instagram 내보내기 파일이 아니에요', '계정 센터의 내 정보 다운로드에서 받은 ZIP을 압축을 풀지 않은 채로 올려 주세요.'],
  'no-follow-data': ['팔로워·팔로잉 정보를 찾지 못했어요', '내 정보 다운로드에서 "팔로워 및 팔로잉"을 포함해 JSON 형식으로 다시 요청한 뒤 올려 주세요.'],
  'read-failed': ['파일을 읽지 못했어요', '파일을 다시 골라 올려 주세요. 그래도 안 되면 다른 브라우저로 다시 내려받아 보세요.'],
}

/**
 * 입력 오류 안내와 "오류 정보 복사" 버튼. 복사되는 글은 diagnostics()가 만든다(아이디·이름·본문 없음).
 * skipped는 JsonBundle.skipped(읽지 못한 JSON 수)다. 클립보드를 쓸 수 없으면 같은 글을 상자 안에 보여 주어 직접 복사하게 한다.
 */
export function inputErrorBox(kind: InputErrorKind, names: string[], skipped = 0, userAgent = navigator.userAgent): HTMLElement {
  const text = diagnostics(names, kind, userAgent, skipped)
  const note = h('p', { class: 'error__note', attrs: { role: 'status' } })
  const copy = button('오류 정보 복사', async () => {
    try {
      await navigator.clipboard.writeText(text)
      note.textContent = '복사했어요. 도움을 요청할 때 함께 붙여 넣어 주세요.'
    } catch {
      note.textContent = '자동으로 복사하지 못했어요. 아래 내용을 직접 복사해 주세요.'
      let area = box.querySelector('textarea')
      if (!area) box.append((area = h('textarea', { class: 'error__details', text, attrs: { readonly: '', rows: '4', 'aria-label': '오류 정보' } })))
      area.focus()
      area.select() // 바로 복사(Ctrl+C·길게 누르기)할 수 있게 고른다
    }
  })
  const box = errorBox(...COPY[kind], copy)
  box.append(note)
  return box
}
