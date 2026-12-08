// 내보내기 fixture 생성기. 키 구조만 실제 내보내기를 본뜨고 값은 모두 지어낸 것이다.

/** 실제 내보내기처럼 UTF-8 바이트를 Latin-1 코드포인트로 넣는다. */
export const mojibake = (s: string): string => String.fromCharCode(...new TextEncoder().encode(s))
