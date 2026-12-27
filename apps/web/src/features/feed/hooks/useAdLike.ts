import { useRef } from 'react';
import { playHaptic } from '@/shared/lib/native/haptic';
import type { FeedAd } from '../lib/types';
import { useAdLikeMutation } from '../queries/advertisement';
import { useFeedViewer } from './useFeedViewer';

// 연타로 둘째 탭이 취소로 넘어가지 않게 첫 탭만 받는 간격(번들 좋아요·광고 콕하기와 같은 값)
const LIKE_TAP_GUARD_MS = 400;

/**
 * BUNCH SPOT 하트(기능명세서 6.1.5 상세 6, 상세 6.1.8도 같은 로직): 누르면 화면을 먼저 바꾸고 지금 번치 명의로 보냄
 * 소속 번치가 없으면 안내 토스트(`asBunch`)이고 좋아요 표시도 빈 하트, 연타는 첫 탭만. 결과는 피드·상세 캐시에 함께 반영(useAdLikeMutation)
 */
export function useAdLike(ad: Pick<FeedAd, 'id' | 'liked'>) {
  const { viewer, asBunch } = useFeedViewer();
  const like = useAdLikeMutation();
  const lastTap = useRef(0);
  const liked = viewer === null ? false : ad.liked;

  const toggle = () => {
    const now = Date.now();
    if (now - lastTap.current < LIKE_TAP_GUARD_MS) return;
    lastTap.current = now;
    asBunch(() => {
      if (!viewer) return;
      // 좋아요를 누를 때만 햅틱(취소는 없음, Figma 햅틱 모음)
      if (!liked) playHaptic('tap');
      like.mutate({ adId: ad.id, liked: !liked, viewerId: viewer.bunchId });
    });
  };

  return { liked, toggle };
}
