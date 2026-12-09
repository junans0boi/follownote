// 화면 언어(Task 12). 문구는 쓰는 자리에서 L('한국어', 'English')로 함께 적는다.
// 언어가 바뀌면 main.ts가 현재 화면을 다시 그리므로, 문구는 모듈을 읽을 때가 아니라 그릴 때 L을 불러야 한다.

export type Lang = 'ko' | 'en'

/** 기본은 한국어. 테스트는 main.ts를 거치지 않으니 늘 한국어다. */
export let lang: Lang = 'ko'

const KEY = 'follownote.lang'

export const L = (ko: string, en: string): string => (lang === 'ko' ? ko : en)

/** 날짜·숫자 형식에 쓰는 로캘. */
export const locale = (): string => (lang === 'ko' ? 'ko-KR' : 'en-US')

/** 영어 단·복수. plural(1, 'person', 'people') → '1 person'. 숫자는 로캘 형식. 한국어 문구에는 쓰지 않는다. */
export const plural = (n: number, one: string, many: string): string => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`

/** 고른 언어가 있으면 그것, 없으면 브라우저 언어(ko로 시작하면 한국어, 아니면 영어). */
export function detectLang(): Lang {
  try {
    const saved = localStorage.getItem(KEY)
    if (saved === 'ko' || saved === 'en') return saved
  } catch {
    // 저장소를 막은 브라우저는 브라우저 언어로
  }
  return (navigator.languages?.[0] ?? navigator.language ?? '').toLowerCase().startsWith('ko') ? 'ko' : 'en'
}

/** 언어를 바꾼다. remember면 이 기기에 기억한다(사용자가 직접 고른 경우). */
export function setLang(next: Lang, remember = false): void {
  lang = next
  document.documentElement.lang = next
  if (!remember) return
  try {
    localStorage.setItem(KEY, next)
  } catch {
    // 기억 못 해도 지금 화면은 바뀐다
  }
}
