'use client';

import { AdPhotoCard } from '@app/design-system';
import { LikeButton } from '@app/design-system/web';
import { useRef } from 'react';
import type { FeedAd } from '../lib/types';
import { FEED_MESSAGES as text } from '../constants/messages';
import { useAdLike } from '../hooks/useAdLike';
import { useAdPick } from '../hooks/useAdPick';
import { useSeenFor } from '../hooks/useSeenFor';

/**
 * 피드 광고 카드(기능명세서 6.1.5, Figma `5081:51444`). 숨기기는 상세에서만(6.1.6·6.1.8)
 * 카드 아래 줄 왼쪽에 하트 + 좋아요 수(6.1.5 상세 6, Figma `13282:57521`)
 * 콕은 명세 022·009
 * 절반 이상이 0.5초 넘게 보이면 노출(`onSeen`). 콕하기·하트 밖을 누르면 BUNCH SPOT 상세로(`onOpen`, 6.1.5 상세 동작 5, IMP-005)
 * 카드 전체가 상세 첫 사진 자리로 옮겨 가는 hero는 번들 카드와 같음(AppTransitions)
 */
export function FeedAdCard({
  ad,
  onSeen,
  heroKey,
  onOpen,
  onPrefetch,
}: {
  ad: FeedAd;
  /** 노출로 볼 만큼 보였을 때(카드마다 한 번, 같은 광고 거르기는 호출자) */
  onSeen?: ((_adId: string) => void) | undefined;
  /** 상세 첫 사진과 잇는 hero 키(피드 자리마다 다름, spotHeroKey) */
  heroKey: string;
  /** 카드를 눌러 상세로 갈 때. 누른 항목(li)을 함께 알림 */
  onOpen: (_ad: FeedAd, _item: HTMLElement | null) => void;
  /** 카드에 손가락이 닿을 때(상세 미리 받기) */
  onPrefetch?: ((_ad: FeedAd) => void) | undefined;
}) {
  const { picked: isPicked, pick } = useAdPick(ad);
  const like = useAdLike(ad);
  const seenRef = useSeenFor<HTMLElement>(() => onSeen?.(ad.id), onSeen !== undefined);

  const itemRef = useRef<HTMLLIElement>(null);

  return (
    // 상세에서 돌아오는 hero 사진(SSGOI 복사본)이 아래 카드에 가리지 않게 그동안만 위로 올림(번들 카드와 같음)
    <li ref={itemRef} className="has-data-ssgoi-crossfade:relative has-data-ssgoi-crossfade:z-1">
      <AdPhotoCard
        title={ad.title}
        titleAs="h2"
        imageSrc={ad.imageSrc}
        logoSrc={ad.logoSrc}
        // 위쪽 문구는 고정, 한 줄 소개는 장소 이름 아래(6.1.5 상세 2·3, IMP-005)
        tagline={text.spotTagline}
        description={ad.introduction}
        location={ad.location}
        tags={ad.tags}
        picked={isPicked}
        onPick={pick}
        ref={seenRef}
        // 카드에 손가락이 닿을 때 상세를 미리 받기 시작
        open={{
          label: text.spotOpenLabel(ad.title),
          onClick: () => onOpen(ad, itemRef.current),
          onPointerDown: () => onPrefetch?.(ad),
        }}
        heroKey={heroKey}
      />
      {/* Figma `13282:57518`: 카드 아래 10, 번들 카드 아래 줄과 같은 높이 24(말풍선·참여 멤버 없음) */}
      <div className="pt-s5 flex">
        <LikeButton
          liked={like.liked}
          count={ad.likeCount}
          label={text.spotLikeLabel(ad.title)}
          onClick={like.toggle}
        />
      </div>
    </li>
  );
}
