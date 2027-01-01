import { toast } from '@app/design-system';
import { useRouter } from 'next/navigation';
import { useRef } from 'react';
import type { FeedSlot } from '../lib/feedSlot';
import type { FeedAd } from '../lib/types';
import { FEED_MESSAGES as text } from '../constants/messages';
import { FEED_PATHS } from '../constants/paths';
import { rememberSpotPreview } from '../lib/spotPreview';
import { usePrefetchSpotDetail, useTakeSpotUnavailable } from '../queries/spotDetail';
import { useFeedViewer } from './useFeedViewer';

// 연타는 첫 탭만(기능명세서 6.1.5 예외, 콕하기와 같은 간격): 둘째 탭은 이동도 클릭 기록도 하지 않음
const OPEN_TAP_GUARD_MS = 400;

/**
 * 피드 BUNCH SPOT 카드 → 상세(6.1.8). 번들 카드(useOpenBundleDetail)와 같이 손가락이 닿을 때 미리 받고, 누르면 기다리지 않고 바로 이동
 * 상세는 받는 동안 카드 데이터로 윗부분을 먼저 그려 카드가 첫 사진 자리로 이어짐(AppTransitions의 피드 hero)
 * 미리 받은 결과가 이미 「볼 수 없음」이면 상세를 열지 않고 안내(6.1.8 예외 1). 그 밖은 상세가 판단
 * 명의를 아직 모르면(앱을 연 직후) 이 확인 없이 이동하고 상세가 판단해 피드로 돌아감
 */
export function useOpenSpotDetail() {
  const router = useRouter();
  const { viewer } = useFeedViewer();
  const viewerId = viewer === undefined ? undefined : (viewer?.bunchId ?? null);
  const prefetchSpot = usePrefetchSpotDetail();
  const takeUnavailable = useTakeSpotUnavailable();
  const lastOpen = useRef(0);

  const prefetch = (ad: FeedAd) => {
    router.prefetch(FEED_PATHS.spot(ad.id));
    // 명의를 모르면 상세가 확인한 뒤 받음. 실패해도 이동은 막지 않음(상세가 다시 받고 안내)
    if (viewerId !== undefined) void prefetchSpot(ad.id, viewerId).catch(() => undefined);
  };

  /** 상세로 이동했으면 true(연타·볼 수 없음으로 막았으면 false). `slot`은 누른 자리 */
  const open = (ad: FeedAd, slot: FeedSlot) => {
    const now = Date.now();
    if (now - lastOpen.current < OPEN_TAP_GUARD_MS) return false;
    lastOpen.current = now;
    if (viewerId !== undefined && takeUnavailable(ad.id, viewerId)) {
      toast(text.bundleUnavailable);
      return false;
    }
    rememberSpotPreview(ad, slot, viewerId);
    prefetch(ad);
    router.push(FEED_PATHS.spot(ad.id));
    return true;
  };

  return { prefetch, open };
}
