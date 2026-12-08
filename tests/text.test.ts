import { expect, test } from 'vitest'
import { fixText, fixDeep } from '../src/parse/text'
import { mojibake } from './fixtures/build'

test('깨진 한글 문자열을 복원한다', () => {
  expect(fixText(mojibake('인스타그램 사용자'))).toBe('인스타그램 사용자')
  expect(fixText(mojibake('😀 이모지'))).toBe('😀 이모지')
  expect(fixText('plain ascii')).toBe('plain ascii')
  expect(fixText('이미 정상')).toBe('이미 정상') // 코드포인트 > 255가 있으면 그대로 둔다
  expect(fixText('café')).toBe('café') // 올바른 UTF-8 바이트열이 아니면 그대로 둔다
})

test('객체 안의 키와 값을 모두 복원한다', () => {
  expect(fixDeep({ [mojibake('프로필 방문')]: [{ value: mojibake('서울'), n: 3 }] }))
    .toEqual({ '프로필 방문': [{ value: '서울', n: 3 }] })
})
