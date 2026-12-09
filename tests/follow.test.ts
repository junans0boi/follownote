import { expect, test } from 'vitest'
import { followStatus } from '../src/metrics/follow'
import { parseExport } from '../src/parse/export'
import { pickVisible, profileUrl } from '../src/ui/views/follow'
import { makeExport } from './fixtures/build'

const names = (l: { username: string }[]) => l.map((e) => e.username)

test('맞팔 분류', () => {
  const d = parseExport(makeExport({ followers: [['a', 'b']], following: ['b', 'c'] }))
  const s = followStatus(d.followers!, d.following!)
  expect(names(s.notFollowingBack)).toEqual(['c'])
  expect(names(s.fans)).toEqual(['a'])
  expect(names(s.mutual)).toEqual(['b'])
})

test('팔로우 시작 날짜: 서로 팔로우는 내가 팔로우한 날, 나만 받음은 상대가 팔로우한 날', () => {
  const d = parseExport(makeExport({ followers: [['a', 'b']], following: ['b', 'c'] }))
  const s = followStatus(d.followers!, d.following!)
  expect(s.mutual[0].since).toBe(d.following![0].since)
  expect(s.mutual[0].since).not.toBe(d.followers![1].since)
  expect(s.fans[0].since).toBe(d.followers![0].since)
})

const e = (username: string, since: number) => ({ username, since })
const sample = [e('mina.k', 300), e('Zed_01', 100), e('bori', 200)]

test('아이디 검색은 대소문자와 앞의 @를 무시한다', () => {
  expect(names(pickVisible(sample, '@ZED', 'date'))).toEqual(['Zed_01'])
  expect(names(pickVisible(sample, '  ', 'name'))).toHaveLength(3)
})

test('이름순은 아이디 알파벳순, 날짜순은 최근 먼저', () => {
  expect(names(pickVisible(sample, '', 'name'))).toEqual(['bori', 'mina.k', 'Zed_01'])
  expect(names(pickVisible(sample, '', 'date'))).toEqual(['mina.k', 'bori', 'Zed_01'])
})

test('프로필 주소는 Instagram 프로필 경로이고 아이디를 인코딩한다', () => {
  expect(profileUrl('mina.k')).toBe('https://www.instagram.com/mina.k/')
  expect(profileUrl('a/b?c')).toBe('https://www.instagram.com/a%2Fb%3Fc/')
})
