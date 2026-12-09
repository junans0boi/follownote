import { diagnostics, type InputKind } from '../input/classify'
import { CorruptZipError, MixedAccountsError, MixedExportsError } from '../input/readZip'
import { L } from '../i18n'
import { button, errorBox, h } from './components'

export type InputErrorKind = Exclude<InputKind, 'instagram-json'> | 'corrupt-zip' | 'mixed-accounts' | 'mixed-exports' | 'no-follow-data' | 'read-failed'

/** readInputs가 던진 오류를 안내 종류로. 모르는 오류는 read-failed. */
export const inputErrorKind = (e: unknown): InputErrorKind =>
  e instanceof MixedAccountsError ? 'mixed-accounts' : e instanceof MixedExportsError ? 'mixed-exports' : e instanceof CorruptZipError ? 'corrupt-zip' : 'read-failed'

// [무슨 일인지, 다시 하는 법]. 사용자를 탓하지 않고 다음 행동을 말한다. 언어가 바뀔 수 있어 부를 때 만든다.
const copyFor = (kind: InputErrorKind): [string, string] => {
  const copy: Record<InputErrorKind, [string, string]> = {
    'corrupt-zip': [
      L('ZIP 파일을 끝까지 읽지 못했어요', "Couldn't read the whole ZIP file"),
      L(
        '내려받는 중에 파일이 잘렸을 수 있어요(안드로이드 NAVER 앱에서 받을 때 알려진 일이에요). Chrome이나 Safari 같은 다른 브라우저로 다시 내려받아 올려 주세요.',
        'The file may have been cut off while downloading (a known issue with the NAVER app on Android). Download it again in another browser, like Chrome or Safari, and upload it.',
      ),
    ],
    'mixed-accounts': [
      L('서로 다른 계정의 파일이 섞여 있어요', 'These files are from different accounts'),
      L('한 번에 한 계정만 분석할 수 있어요. 한 계정의 파일만 골라 다시 올려 주세요.', 'You can analyze one account at a time. Choose files from just one account and upload them again.'),
    ],
    'mixed-exports': [
      L('다른 날 받은 내보내기가 섞였어요', 'These exports are from different days'),
      L(
        "한 번에는 같은 날 받은 내보내기만 올려 주세요. 예전 것은 '이전 ZIP 선택'으로 올려 주세요. 그러면 둘을 비교해 보여줘요.",
        "Upload only exports from the same day at once. Add the older one with 'Choose previous ZIP', and you'll see the two compared.",
      ),
    ],
    'instagram-media': [
      L('사진과 영상만 든 ZIP이에요', 'This ZIP has only photos and videos'),
      L(
        '내보내기가 ZIP 여러 개로 나뉘어 왔다면 나머지 ZIP도 함께 올려 주세요. 여러 파일을 한 번에 고를 수 있어요.',
        'If your export came split into several ZIPs, upload the rest too. You can choose several files at once.',
      ),
    ],
    'instagram-html': [
      L('HTML 형식으로 받은 파일이에요', 'This export is in HTML format'),
      L('이 앱은 JSON 형식을 읽어요. 내 정보 다운로드에서 형식을 JSON으로 골라 다시 요청해 주세요.', 'This app reads JSON. In Download your information, choose JSON as the format and request it again.'),
    ],
    'loose-dm': [
      L('대화 파일은 낱개로는 구분할 수 없어요', "Chat files can't be told apart on their own"),
      L(
        '대화마다 같은 이름의 파일이 있어서 폴더 구조가 필요해요. 내보내기 ZIP을 압축을 풀지 않은 채로 올려 주세요.',
        'Every chat has a file with the same name, so the folder structure is needed. Upload the export ZIP without unzipping it.',
      ),
    ],
    facebook: [
      L('Facebook 데이터 파일이에요', 'This is a Facebook data file'),
      L('계정 센터의 내 정보 다운로드에서 Instagram 계정을 골라 다시 요청해 주세요.', 'In the Accounts Center, open Download your information, choose your Instagram account, and request it again.'),
    ],
    unknown: [
      L('Instagram 내보내기 파일이 아니에요', "This isn't an Instagram export file"),
      L('계정 센터의 내 정보 다운로드에서 받은 ZIP을 압축을 풀지 않은 채로 올려 주세요.', 'Upload the ZIP from Download your information in the Accounts Center, without unzipping it.'),
    ],
    'no-follow-data': [
      L('팔로워·팔로잉 정보를 찾지 못했어요', "Couldn't find followers or following"),
      L(
        '내 정보 다운로드에서 "팔로워 및 팔로잉"을 포함해 JSON 형식으로 다시 요청한 뒤 올려 주세요.',
        'In Download your information, include "Followers and following", choose JSON, request it again, and upload it.',
      ),
    ],
    'read-failed': [
      L('파일을 읽지 못했어요', "Couldn't read the file"),
      L('파일을 다시 골라 올려 주세요. 그래도 안 되면 다른 브라우저로 다시 내려받아 보세요.', "Choose the file and upload it again. If that doesn't work, try downloading it again in another browser."),
    ],
  }
  return copy[kind]
}

/**
 * 입력 오류 안내와 "오류 정보 복사" 버튼. 복사되는 글은 diagnostics()가 만든다(아이디·이름·본문 없음).
 * skipped는 JsonBundle.skipped(읽지 못한 JSON 수)다. 클립보드를 쓸 수 없으면 같은 글을 상자 안에 보여 주어 직접 복사하게 한다.
 */
export function inputErrorBox(kind: InputErrorKind, names: string[], skipped = 0, userAgent = navigator.userAgent): HTMLElement {
  const text = diagnostics(names, kind, userAgent, skipped)
  const note = h('p', { class: 'error__note', attrs: { role: 'status' } })
  const copy = button(L('오류 정보 복사', 'Copy error info'), async () => {
    try {
      await navigator.clipboard.writeText(text)
      note.textContent = L('복사했어요. 도움을 요청할 때 함께 붙여 넣어 주세요.', 'Copied. Paste it in when you ask for help.')
    } catch {
      note.textContent = L('자동으로 복사하지 못했어요. 아래 내용을 직접 복사해 주세요.', "Couldn't copy automatically. Copy the text below yourself.")
      let area = box.querySelector('textarea')
      if (!area) box.append((area = h('textarea', { class: 'error__details', text, attrs: { readonly: '', rows: '4', 'aria-label': L('오류 정보', 'Error info') } })))
      area.focus()
      area.select() // 바로 복사(Ctrl+C·길게 누르기)할 수 있게 고른다
    }
  })
  const box = errorBox(...copyFor(kind), copy)
  box.append(note)
  return box
}
