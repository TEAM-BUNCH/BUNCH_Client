import { describe, expect, it } from 'vitest';
import { sharedKeys } from '@/shared/query/keys';
import { bunchSearchKeys } from './keys';

describe('bunchSearchKeys', () => {
  it('검색 결과 key는 그 명의 key 아래이고, 다른 기능이 무효화하는 shared key와 같다', () => {
    const results = bunchSearchKeys.results('1', '캠핑');
    expect(results.slice(0, 2)).toEqual(bunchSearchKeys.viewer('1'));
    expect(results.slice(0, 3)).toEqual(sharedKeys.bunchSearchResults('1'));
  });
});
