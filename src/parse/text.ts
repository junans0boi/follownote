// 내보내기 문자열은 UTF-8 바이트가 Latin-1 코드포인트로 하나씩 들어 있다.
const decoder = new TextDecoder('utf-8', { fatal: true })

/** 깨진 문자열을 UTF-8로 복원한다. 복원할 수 없으면(이미 정상이거나 바이트열이 아니면) 원문을 돌려준다. */
export function fixText(s: string): string {
  if (!/[\x80-\xff]/.test(s) || /[^\x00-\xff]/.test(s)) return s
  const bytes = new Uint8Array(s.length)
  for (let i = 0; i < s.length; i++) bytes[i] = s.charCodeAt(i)
  try {
    return decoder.decode(bytes)
  } catch {
    return s
  }
}

/** 객체·배열 안의 모든 문자열 값과 키를 복원한 새 값을 돌려준다. */
export function fixDeep<T>(v: T): T {
  if (typeof v === 'string') return fixText(v) as T
  if (Array.isArray(v)) return v.map(fixDeep) as T
  if (v && typeof v === 'object') {
    const out: Record<string, unknown> = {}
    for (const [k, x] of Object.entries(v)) out[fixText(k)] = fixDeep(x)
    return out as T
  }
  return v
}
