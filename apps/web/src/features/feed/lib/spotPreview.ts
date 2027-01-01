import type { FeedSlot } from './feedSlot';
import type { FeedAd } from './types';

/**
 * 피드 BUNCH SPOT 카드와 상세 첫 사진을 잇는 공유 요소 키(번들과 같은 피드 hero, AdPhotoCard·PhotoCarousel `heroKey`)
 * 같은 광고가 피드 여러 자리에 올 수 있어 광고 ID가 아니라 피드 자리(entry key)로 만듦. SSGOI는 키마다 DOM상 첫 요소만 짝으로 써서,
 * 광고 ID로 두면 둘째 자리 카드를 눌러도 첫 자리 카드에서 날아오고 그리로 돌아감(#870 리뷰)
 */
export const spotHeroKey = (slot: string) => `spot-photo-${slot}`;

type SpotPreview = { ad: FeedAd; slot: FeedSlot; viewerId: string | null | undefined };

// 피드 카드로 연 BUNCH SPOT의 카드 데이터와 누른 자리(hero 키와 숨김 안내 자리). 상세를 받는 동안 같은 자리(프로필 줄·장소 정보·첫 사진)를 먼저 그려 hero가 바로 이어짐(번들 bundlePreview와 같음)
// ponytail: 연 스팟만 쌓이고 지우지 않음(광고 장소 수만큼이라 적음)
const previews = new Map<string, SpotPreview>();

export const rememberSpotPreview = (
  ad: FeedAd,
  slot: FeedSlot,
  viewerId: string | null | undefined,
) => previews.set(ad.id, { ad, slot, viewerId });

/**
 * 연 명의와 지금 명의가 같을 때만 카드 데이터를 돌려줌(콕 여부가 명의마다 달라서)
 * 번치를 바꾼 뒤 뒤로·앞으로로 같은 상세를 다시 열면 다른 번치의 콕 여부가 잠깐 보이던 문제(#870 보안 리뷰)
 * 명의를 모를 때(undefined) 연 카드 데이터도 그 뒤 명의가 정해지면 쓰지 않음(누구 명의 값인지 몰라서). 피드는 명의를 안 뒤에 받아 드문 경우
 */
export const getSpotPreview = (adId: string, viewerId: string | null | undefined) => {
  const preview = previews.get(adId);
  return preview?.viewerId === viewerId ? preview : undefined;
};

/** 테스트 사이에 상태를 비움 */
export const clearSpotPreviews = () => previews.clear();
