import { describe, expect, it } from 'vitest'
import { parseExport } from '../src/parse/export'
import { pickVisible } from '../src/ui/views/follow'
import { makeExport } from './fixtures/build'

const profile = (username: string, name: string, lang: 'ko' | 'en' = 'ko') => ({
  title: '',
  media: [],
  label_values: [
    { label: 'URL', value: `https://www.instagram.com/${username}` },
    { label: lang === 'ko' ? '이름' : 'Name', value: name },
    { label: lang === 'ko' ? '사용자 이름' : 'Username', value: username },
  ],
})

describe('아이디 → 이름', () => {
  it('친한 친구·추천 제외 파일에서 이름을 모은다 (한국어·영어 라벨)', () => {
    const m = makeExport({ followers: [['mina.k', 'joon']], following: ['mina.k'] })
    m.set('connections/followers_and_following/close_friends.json', { relationships_close_friends: [profile('mina.k', '민아')] })
    m.set('connections/followers_and_following/removed_suggestions.json', { relationships_dismissed_suggested_users: [profile('joon', 'Joon', 'en')] })
    const d = parseExport(m)
    expect(d.names?.get('mina.k')).toBe('민아')
    expect(d.names?.get('joon')).toBe('Joon')
  })

  it('이름 파일이 없으면 null, Threads·DM 경로는 보지 않는다', () => {
    const m = makeExport({ followers: [['a']], following: ['a'] })
    m.set('your_instagram_activity/threads/close_friends.json', { x: [profile('a', '스레드')] })
    expect(parseExport(m).names).toBeNull()
  })

  it('검색은 이름으로도 찾는다', () => {
    const items = [{ username: 'mina.k', since: 1 }, { username: 'joon', since: 2 }]
    expect(pickVisible(items, '민아', 'name', new Map([['mina.k', '민아']])).map((e) => e.username)).toEqual(['mina.k'])
  })
})
