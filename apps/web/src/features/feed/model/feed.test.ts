import { afterEach, describe, expect, it, vi } from 'vitest';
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

  it.each([
    ['위치 안내가 있으면 주소보다 먼저', '서울숲역 도보 7분', '서울 성동구', '서울숲역 도보 7분'],
    ['위치 안내가 없으면 주소', undefined, '서울 성동구', '서울 성동구'],
    ['위치 안내가 null이면 주소', null, '서울 성동구', '서울 성동구'],
    ['위치 안내가 공백뿐이면 주소', '  ', '서울 성동구', '서울 성동구'],
    ['둘 다 없으면 장소 이름', undefined, undefined, '플로디스튜디오'],
  ])('위치: %s', (_case, locationGuide, address, expected) => {
    expect(toFeedAd({ ...ad, locationGuide, place: { ...ad.place, address } }).location).toBe(
      expected,
    );
  });

  it('사진 목록이 없으면 대표 사진만, 빈 소개글은 없음으로 본다', () => {
    expect(toFeedAd({ ...ad, description: '  ' })).toMatchObject({
      photos: ['/ad.jpg'],
      about: undefined,
    });
  });

  it.each(['javascript:alert(1)', 'data:text/html,hi', 'http://flody.studio', 'not a url'])(
    '연결 링크가 https가 아니면(%s) 링크 없음(「길찾기」 숨김)',
    (externalLink) => {
      expect(toFeedAd({ ...ad, externalLink }).linkUrl).toBeUndefined();
    },
  );

  describe('앱 자기 출처', () => {
    afterEach(() => {
      vi.unstubAllGlobals();
    });

    it('연결 링크가 앱 자기 출처면 링크 없음(쉘이 웹뷰 안에서 열어 앱 밖으로 나가지 않음)', () => {
      vi.stubGlobal('location', { origin: 'https://app.bunch.kr' });
      expect(
        toFeedAd({ ...ad, externalLink: 'https://app.bunch.kr/feed' }).linkUrl,
      ).toBeUndefined();
      expect(toFeedAd({ ...ad, externalLink: 'https://flody.studio' }).linkUrl).toBe(
        'https://flody.studio/',
      );
    });
  });
});
