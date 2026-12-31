import { describe, expect, it } from 'vitest';
import { toRecommendedBunches, toSearchResultPage } from './bunchSearch';

const bunch = {
  id: 3,
  name: '캠핑러버',
  imageUrl: null,
  characterType: 'TYPE_2' as const,
  visibility: 'PRIVATE' as const,
};

describe('번치 검색 응답 변환', () => {
  it('검색 결과를 화면 모델로 바꾼다(기본 이미지, 비공개, 지금 번치)', () => {
    const page = toSearchResultPage({
      items: [
        { bunch, introduction: '소개', followState: 'REQUESTED', followId: 9, current: false },
      ],
      page: 0,
      size: 20,
      totalElements: 1,
      hasNext: false,
    });
    expect(page.items[0]).toMatchObject({
      id: '3',
      isPrivate: true,
      isCurrent: false,
    });
    expect(page.items[0]?.imageSrc).toMatch(/\S/);
  });

  it('추천 이유는 서버 값으로 문구를 만들고, 값이 빠졌으면 서버 message를 쓴다', () => {
    const reasons = toRecommendedBunches({
      items: [
        { type: 'FOLLOWED_BY_ONE' as const, bunchName: '산책클럽' },
        { type: 'FOLLOWED_BY_MANY' as const, count: 3 },
        { type: 'MEMBER_IN' as const, nickname: '경진' },
        { type: 'RECENT_BUNDLE' as const },
        { type: 'MEMBER_IN' as const },
      ].map((reason) => ({
        bunch,
        introduction: '',
        followState: 'NONE' as const,
        reason: { message: '서버 문구', ...reason },
      })),
    }).map((item) => item.reason);
    expect(reasons).toEqual([
      '산책클럽 번치가 팔로우해요',
      '팔로우한 번치 3곳이 팔로우해요',
      '경진님이 속한 번치예요',
      '최근에 새 번들을 올렸어요',
      '서버 문구',
    ]);
  });
});
