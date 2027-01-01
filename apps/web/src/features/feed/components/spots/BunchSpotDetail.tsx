'use client';

import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { usePreservedCallback } from 'react-simplikit';
import { isUnavailableTarget } from '@/shared/api/client/errorStatus';
import { isNativeShell } from '@/shared/bridge/client';
import { useBackOr } from '@/shared/hooks/useBackOr';
import { toastAfterNavigation } from '@/shared/lib/navigation/toastAfterNavigation';
import { FEED_MESSAGES as text } from '../../constants/messages';
import { FEED_PATHS } from '../../constants/paths';
import { useAdLike } from '../../hooks/useAdLike';
import { useAdPick } from '../../hooks/useAdPick';
import { useFeedViewer } from '../../hooks/useFeedViewer';
import { useHideAdConfirm } from '../../hooks/useHideAdConfirm';
import { leaveHiddenSlot } from '../../lib/hiddenAds';
import { getSpotPreview, spotHeroKey } from '../../lib/spotPreview';
import { toFeedAd } from '../../model/feed';
import { useForgetHiddenSpot } from '../../queries/hideAd';
import { spotDetailQueryOptions } from '../../queries/spotDetail';
import { BunchSpotDetailScreen } from './BunchSpotDetailScreen';
import { BunchSpotDetailSkeleton } from './BunchSpotDetailSkeleton';

// 기기·브라우저 뒤로 가기는 주소가 먼저 바뀌고 화면은 조금 뒤 사라짐: 그사이 온 응답으로 한 번 더 뒤로 가지 않게 주소를 봄
const isOnSpot = (adId: string) => window.location.pathname === FEED_PATHS.spot(adId);

/**
 * BUNCH SPOT 상세(기능명세서 6.1.8): 광고 조회(명세 024)를 받아 화면에 넘기고 이동·토스트를 맡음
 * 피드 카드로 열면 받는 동안 카드 데이터로 윗부분을 먼저 그림(hero가 첫 사진으로 이어짐). 진입 때마다 콕 여부를 새로 받음(spotDetailQueryOptions `refetchOnEntry`)
 * 볼 수 없게 된 스팟(404·403·400)은 「삭제되었거나 볼 수 없는 내용이에요」, 그 밖의 실패는 오류 안내를 들고 피드로
 * 헤더 더보기로 숨기면(6.1.6과 같은 시트) 피드로 돌아가, 누른 카드 자리에 숨김 안내를 보임(`FeedHiddenAd`). 주소로 바로 열어 돌아갈 자리를 모르면 토스트로 알림
 */
export function BunchSpotDetail({ adId }: { adId: string }) {
  const backOr = useBackOr();
  const { viewer, viewerFailed } = useFeedViewer();
  const viewerId = viewer === undefined ? undefined : (viewer?.bunchId ?? null);
  const detail = useQuery(spotDetailQueryOptions(adId, viewerId));
  // 진입 때 카드 데이터를 고정(같은 광고를 다시 열어 바뀌어도 이 화면은 그대로). 다른 명의로 연 카드 데이터는 쓰지 않음
  const [entry] = useState(() => getSpotPreview(adId, viewerId));
  // 머무는 동안 명의가 바뀌어도(다른 탭에서 번치 전환) 이전 명의의 콕 여부를 그리지 않게 쓸 때마다 다시 비교(PR #887 리뷰)
  const preview = entry?.viewerId === viewerId ? entry : undefined;
  const ad = detail.data ? toFeedAd(detail.data) : preview?.ad;
  const { picked, pick } = useAdPick(
    ad ?? { id: adId, title: '', picked: false, pinId: undefined },
  );
  const like = useAdLike(ad ?? { id: adId, liked: false });
  // 피드로 돌아가기는 한 번만(「볼 수 없음」과 숨기기 성공이 겹쳐도)
  const left = useRef(false);
  const { openHideConfirm, hiding, hidden, sheetClosed } = useHideAdConfirm({
    ad: { id: adId, title: ad?.title ?? '' },
    // 시트를 연 뒤 명의가 바뀔 수 있어 끝났을 때의 `preview`를 봄
    onHidden: usePreservedCallback(() => {
      if (left.current || !isOnSpot(adId)) return;
      left.current = true;
      if (preview) leaveHiddenSlot({ ...preview.slot, ad: preview.ad });
      backOr(FEED_PATHS.home);
      if (!preview) toastAfterNavigation(text.adHidden);
    }),
  });
  useForgetHiddenSpot(adId);

  // 볼 수 없게 됐으면(404·403·400) 전에 받은 상세가 남아 있어도 떠남: 노출이 끝난 스팟에 콕하기·길찾기가 눌리지 않게(6.1.8 예외, PR #887 리뷰)
  // 그 밖의 실패는 받은 내용이 없을 때만 떠남(이미 받은 상세는 일시적인 다시 받기 실패에도 그대로 둠)
  // 다시 받는 중(오프라인으로 멈춘 paused 포함)과 명의를 모를 때는 판단을 미룸: 받은 상세가 있으면 지난 실패의 error가 새 응답까지 남아,
  // 뒤로·앞으로로 다시 들어오면 새 응답 전에 떠나게 됨(PR #887 리뷰)
  const unavailable =
    viewerId !== undefined && detail.fetchStatus === 'idle' && isUnavailableTarget(detail.error);
  const failed =
    !detail.data && !unavailable && (detail.isError || (viewer === undefined && viewerFailed));
  useEffect(() => {
    // 숨기는 중·숨긴 뒤에 다시 받은 「볼 수 없음」은 숨긴 결과라 안내하지 않음(숨기기가 실패하면 그때 판단)
    if (left.current || hiding || hidden || !(unavailable || failed) || !isOnSpot(adId)) return;
    left.current = true;
    backOr(FEED_PATHS.home);
    toastAfterNavigation(unavailable ? text.bundleUnavailable : text.actionFailed);
  }, [adId, unavailable, failed, hiding, hidden, backOr]);

  const back = () => backOr(FEED_PATHS.home);
  // 주소로 바로 열어 카드 데이터가 없으면 받는 동안 스켈레톤
  if (!ad) return <BunchSpotDetailSkeleton onBack={back} />;
  return (
    <BunchSpotDetailScreen
      ad={ad}
      heroKey={spotHeroKey(preview?.slot.key ?? adId)}
      loading={!detail.data}
      picked={picked}
      onPick={pick}
      liked={like.liked}
      onLike={like.toggle}
      onBack={back}
      onMore={openHideConfirm}
      hiding={(hiding || hidden) && sheetClosed}
      directionsNewTab={!isNativeShell()}
    />
  );
}
