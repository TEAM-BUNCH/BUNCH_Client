import { describe, expect, it } from 'vitest';
import { expectedFollowState } from './followStatus';

describe('expectedFollowState', () => {
  it('공개 번치는 바로 팔로잉, 비공개 번치는 요청됨으로 예상한다', () => {
    expect(expectedFollowState(false)).toBe('FOLLOWING');
    expect(expectedFollowState(true)).toBe('REQUESTED');
  });
});
