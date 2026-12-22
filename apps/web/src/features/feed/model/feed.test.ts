import { describe, expect, it } from 'vitest';
import { toFeedAd } from './feed';

const ad = {
  id: 71,
  name: '플로디스튜디오',
  introduction: '도자기 원데이 클래스',
  photoUrl: '/ad.jpg',
  tags: [],
  place: { provider: 'kakao', externalId: 'ad-71', name: '플로디스튜디오' },
  pinned: false,
  canPin: true,
};

describe('toFeedAd', () => {
  it('사진 목록·소개글·https 연결 링크를 상세 값으로 옮긴다', () => {
    expect(
      toFeedAd({
        ...ad,
        photoUrls: ['/ad.jpg', '/ad-2.jpg'],
        description: '첫 줄\n둘째 줄',
        externalLink: 'https://flody.studio/oneday',
      }),
    ).toMatchObject({
      imageSrc: '/ad.jpg',
      photos: ['/ad.jpg', '/ad-2.jpg'],
      introduction: '도자기 원데이 클래스',
      about: '첫 줄\n둘째 줄',
      linkUrl: 'https://flody.studio/oneday',
    });
  });

  it('사진 목록이 없으면 대표 사진만, 빈 소개글은 없음으로 본다', () => {
    expect(toFeedAd({ ...ad, description: '  ' })).toMatchObject({
      photos: ['/ad.jpg'],
      about: undefined,
    });
  });

  it.each(['javascript:alert(1)', 'http://flody.studio', 'not a url'])(
    '연결 링크가 https가 아니면(%s) 링크 없음(「길찾기」 숨김)',
    (externalLink) => {
      expect(toFeedAd({ ...ad, externalLink }).linkUrl).toBeUndefined();
    },
  );
});
