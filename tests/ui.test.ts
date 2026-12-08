import { expect, test, vi } from 'vitest'
import { debounce } from '../src/ui/components'
import { parseHash, subHash, tabFromHash } from '../src/ui/shell'
import { radioKeyIndex } from '../src/ui/views/follow'

test('해시에서 탭과 하위 주소를 읽는다', () => {
  expect(parseHash('#summary')).toEqual({ tab: 'summary', sub: null })
  expect(parseHash('#dm')).toEqual({ tab: 'dm', sub: null })
  expect(parseHash('#dm/')).toEqual({ tab: 'dm', sub: null })
  expect(parseHash(subHash('dm', 'inbox/민지_123'))).toEqual({ tab: 'dm', sub: 'inbox/민지_123' })
  expect(parseHash('#dm/%E0%A4%A')).toEqual({ tab: 'dm', sub: null }) // 잘못된 인코딩은 탭만
  expect(parseHash('')).toBeNull()
  expect(parseHash('#main')).toBeNull()
  expect(parseHash('#toString')).toBeNull() // 객체 기본 속성을 탭으로 읽지 않는다
})

test('tabFromHash는 dm/대화ID를 dm 탭으로 본다', () => {
  expect(tabFromHash('#dm/abc')).toBe('dm')
  expect(tabFromHash('#follow')).toBe('follow')
  expect(tabFromHash('#nope')).toBeNull()
})

test('debounce는 마지막 호출만 ms 뒤에 한 번 실행한다', () => {
  vi.useFakeTimers()
  const seen: string[] = []
  const say = debounce((t: string) => seen.push(t), 300)
  say('a')
  say('b')
  vi.advanceTimersByTime(299)
  expect(seen).toEqual([])
  say('c')
  vi.advanceTimersByTime(300)
  expect(seen).toEqual(['c'])
  vi.useRealTimers()
})

test('라디오 묶음 화살표 키는 끝에서 처음으로 돈다', () => {
  expect(radioKeyIndex('ArrowRight', 0, 3)).toBe(1)
  expect(radioKeyIndex('ArrowDown', 2, 3)).toBe(0)
  expect(radioKeyIndex('ArrowLeft', 0, 3)).toBe(2)
  expect(radioKeyIndex('ArrowUp', 1, 3)).toBe(0)
  expect(radioKeyIndex('Home', 2, 3)).toBe(0)
  expect(radioKeyIndex('End', 0, 3)).toBe(2)
  expect(radioKeyIndex('Enter', 0, 3)).toBeNull()
})
