'use client';

import { ConfirmSheet } from '@app/design-system/web';
import Image, { type StaticImageData } from 'next/image';
import { useState } from 'react';
import placeHidden from '@/shared/assets/images/empty/place-hidden.svg';
import { useScreenOverlay } from '@/shared/hooks/overlay/useScreenOverlay';
import type { FeedAd } from '../lib/types';
import { FEED_MESSAGES as text } from '../constants/messages';
import { useHideAdMutation } from '../queries/advertisement';

/**
 * BUNCH SPOT 더보기 → 「이 장소를 숨길까요?」 확인 시트 → 숨기기(기능명세서 6.1.6, Figma `5367:102664`). 피드 카드와 상세가 함께 씀
 * 확인하면 바로 보내고(닫히는 중 화면을 떠나도 숨기기로 정한 것은 보냄), 시트가 다 닫힌 뒤 성공했으면 `onHidden`. 화면을 떠났으면 부르지 않음
 * 실패 안내는 mutation의 공통 토스트. 숨기는 중과 숨긴 뒤에는 다시 열지 않음
 */
export function useHideAdConfirm({
  ad,
  onHidden,
  dropCard,
}: {
  ad: Pick<FeedAd, 'id' | 'title'>;
  onHidden: () => void;
  /** 성공하면 받아 둔 피드에서도 카드를 뺄지(카드 자리에 숨김 안내를 보이는 피드 카드는 빼지 않음) */
  dropCard: boolean;
}) {
  const hide = useHideAdMutation({ dropCard });
  // 시트가 다 닫힌 뒤에 받는 중 문구를 채움(닫히는 동안 배경의 알림은 읽히지 않음)
  const [sheetClosed, setSheetClosed] = useState(true);
  const openOverlay = useScreenOverlay();

  const openHideConfirm = () => {
    if (hide.isPending || hide.isSuccess) return;
    setSheetClosed(false);
    let result: Promise<boolean> | undefined;
    openOverlay(
      (rootProps, close) => (
        <ConfirmSheet
          {...rootProps}
          title={
            <>
              {text.adHideTitle}
              <span className="sr-only"> {ad.title}</span>
            </>
          }
          description={text.adHideDescription}
          // Figma 5367:102664: 72×72(일러스트 자리 size-18)
          illustration={
            <Image
              src={placeHidden as StaticImageData}
              alt=""
              width={72}
              height={72}
              className="size-full"
            />
          }
          illustrationClassName="size-18"
          confirmLabel={text.adHide}
          onConfirm={() => {
            result = new Promise((resolve) =>
              hide.mutate(ad.id, {
                onSuccess: () => resolve(true),
                onError: () => resolve(false),
              }),
            );
            close();
          }}
        />
      ),
      // 시트가 다 닫힌 뒤 알려 초점이 더보기 버튼을 거쳐 다음 자리로 옮겨 가게 함
      () => {
        setSheetClosed(true);
        void result?.then((done) => done && onHidden());
      },
    );
  };

  return { openHideConfirm, hiding: hide.isPending, hidden: hide.isSuccess, sheetClosed };
}
