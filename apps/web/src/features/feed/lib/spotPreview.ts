import type { FeedAd } from './types';

/**
 * 피드 BUNCH SPOT 카드와 상세 첫 사진을 잇는 공유 요소 키(번들과 같은 피드 hero, AdPhotoCard·PhotoCarousel `heroKey`)
 * 같은 광고가 피드 여러 자리에 올 수 있어 광고 ID가 아니라 피드 자리(entry key)로 만듦. SSGOI는 키마다 DOM상 첫 요소만 짝으로 써서,
 * 광고 ID로 두면 둘째 자리 카드를 눌러도 첫 자리 카드에서 날아오고 그리로 돌아감(#870 리뷰)
 */
export const spotHeroKey = (slot: string) => `spot-photo-${slot}`;

type SpotPreview = { ad: FeedAd; heroKey: string };

// 피드 카드로 연 BUNCH SPOT의 카드 데이터와 누른 자리의 hero 키. 상세를 받는 동안 같은 자리(프로필 줄·장소 정보·첫 사진)를 먼저 그려 hero가 바로 이어짐(번들 bundlePreview와 같음)
// ponytail: 연 스팟만 쌓이고 지우지 않음(광고 장소 수만큼이라 적음)
const previews = new Map<string, SpotPreview>();

export const rememberSpotPreview = (ad: FeedAd, heroKey: string) =>
  previews.set(ad.id, { ad, heroKey });

export const getSpotPreview = (adId: string) => previews.get(adId);

/** 테스트 사이에 상태를 비움 */
export const clearSpotPreviews = () => previews.clear();
