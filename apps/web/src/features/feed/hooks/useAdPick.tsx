'use client';

import { ConfirmDialog } from '@app/design-system';
import { useRef } from 'react';
import { usePreservedCallback } from 'react-simplikit';
import { useScreenOverlay } from '@/shared/hooks/overlay/useScreenOverlay';
import { playHaptic } from '@/shared/lib/native/haptic';
import type { FeedAd } from '../lib/types';
import { FEED_MESSAGES as text } from '../constants/messages';
import { subjectParticle } from '../lib/josa';
import { useAdKokMutation } from '../queries/advertisement';
import { useFeedViewer } from './useFeedViewer';

// 연타로 둘째 탭이 콕 취소로 넘어가지 않게 첫 탭만 받는 간격(기능명세서 6.1.5)
const PICK_TAP_GUARD_MS = 400;

/**
 * BUNCH SPOT 「콕하기」·「콕 했어요」(기능명세서 6.1.5, 상세 6.1.8도 같은 로직): 콕하기는 바로 보내고, 콕 했어요는 콕 취소 확인 창
 * 소속 번치가 없으면 안내 토스트(`asBunch`), 연타는 첫 탭만. 결과는 피드·상세 캐시에 함께 반영(useAdKokMutation)
 */
export function useAdPick(ad: Pick<FeedAd, 'id' | 'title' | 'picked' | 'pinId'>) {
  const { viewer, asBunch } = useFeedViewer();
  const kok = useAdKokMutation();
  const openOverlay = useScreenOverlay();
  const lastTap = useRef(0);
  // 확인 창이 열린 사이 명의가 바뀌었는지 볼 때 그 시점의 명의
  const viewerId = usePreservedCallback(() =>
    viewer === undefined ? undefined : (viewer?.bunchId ?? null),
  );
  const picked = viewer === null ? false : ad.picked;

  // 창을 연 명의로만 보냄(그사이 명의가 바뀌었으면 보내지 않음)
  const openPickCancel = (pinId: number, openedAs: string) =>
    openOverlay((rootProps, close) => (
      <ConfirmDialog
        {...rootProps}
        title={text.pickCancelTitle}
        description={text.pickCancelDescription(ad.title, subjectParticle(ad.title))}
        cancelLabel={text.pickCancelNo}
        confirmLabel={text.pickCancelConfirm}
        onConfirm={() => {
          if (viewerId() === openedAs) {
            kok.mutate({ adId: ad.id, viewerId: openedAs, pin: false, pinId });
          }
          close();
        }}
      />
    ));

  const pick = () => {
    const now = Date.now();
    if (now - lastTap.current < PICK_TAP_GUARD_MS) return;
    lastTap.current = now;
    asBunch(() => {
      if (!viewer) return;
      const bunchId = viewer.bunchId;
      // 콕 응답 전(콕 ID 없음)에는 취소를 받지 않음. 콕하기를 누를 때만 햅틱(Figma 햅틱 모음)
      if (!picked) {
        playHaptic('tap');
        kok.mutate({ adId: ad.id, viewerId: bunchId, pin: true });
      } else if (ad.pinId !== undefined) openPickCancel(ad.pinId, bunchId);
    });
  };

  return { picked, pick };
}
