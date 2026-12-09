import type { FollowEntry } from '../parse/types'

/**
 * 맞팔 현황. notFollowingBack(맞팔 아님)과 mutual은 following 쪽 날짜(내가 팔로우한 날),
 * fans(나만 받음)는 followers 쪽 날짜(상대가 나를 팔로우한 날)를 쓴다.
 */
export function followStatus(
  followers: FollowEntry[],
  following: FollowEntry[],
): { notFollowingBack: FollowEntry[]; fans: FollowEntry[]; mutual: FollowEntry[] } {
  const ers = new Set(followers.map((f) => f.username))
  const ing = new Set(following.map((f) => f.username))
  return {
    notFollowingBack: following.filter((f) => !ers.has(f.username)),
    fans: followers.filter((f) => !ing.has(f.username)),
    mutual: following.filter((f) => ers.has(f.username)),
  }
}
