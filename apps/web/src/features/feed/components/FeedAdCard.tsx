'use client';

import { cn, AdPhotoCard } from '@app/design-system';
import { ConfirmSheet, LikeButton } from '@app/design-system/web';
import Image, { type StaticImageData } from 'next/image';
import { useEffect, useRef, useState } from 'react';
import placeHidden from '@/shared/assets/images/empty/place-hidden.svg';
import { isNativeShell } from '@/shared/bridge/client';
import { useScreenOverlay } from '@/shared/hooks/overlay/useScreenOverlay';
import { useReducedMotion } from '@/shared/hooks/useReducedMotion';
import type { FeedAd } from '../lib/types';
import { FEED_MESSAGES as text } from '../constants/messages';
import { useAdLike } from '../hooks/useAdLike';
import { useAdPick } from '../hooks/useAdPick';
import { useSeenFor } from '../hooks/useSeenFor';
import { useHideAdMutation } from '../queries/advertisement';

// 숨김 안내를 보여 주는 시간(기능명세서 6.1.6 상세 4 「3초 뒤 자동으로 사라짐」)과, 그 뒤 카드가 접히며 사라지는 시간(요청 값, Figma에 없음)
const HIDDEN_NOTICE_MS = 3000;
const COLLAPSE_MS = 400;
// 외부 링크 연타는 첫 탭만(기능명세 6.1.5 예외)
const LINK_TAP_GUARD_MS = 400;

/**
 * 피드 광고 카드(기능명세서 6.1.5~6.1.6, Figma `5081:51444`·`5367:102664`): 콕하기와 더보기 → 확인 시트 → 숨김 안내 → 접히며 사라짐
 * 카드 아래 줄 왼쪽에 하트 + 좋아요 수(6.1.5 상세 6, Figma `13282:57521`). 숨긴 카드에는 없음
 * 콕은 명세 022·009, 숨김은 명세 023(숨긴 광고는 서버가 피드에서 뺌)
 * 절반 이상이 0.5초 넘게 보이면 노출(`onSeen`). 콕하기·더보기 밖을 누르면 BUNCH SPOT 상세로(`onOpen`, 6.1.5 상세 동작 5, IMP-005)
 * 상세를 꺼 둔 동안(`detailEnabled` false, #896)은 외부 링크를 열고 클릭을 셈(`onLinkOpen`)
 * 카드 전체가 상세 첫 사진 자리로 옮겨 가는 hero는 번들 카드와 같음(AppTransitions)
 */
export function FeedAdCard({
  ad,
  onGone,
  onSeen,
  heroKey,
  onOpen,
  onPrefetch,
  detailEnabled = true,
  likeEnabled = true,
  onLinkOpen,
}: {
  ad: FeedAd;
  /** 다 사라졌을 때. 초점이 카드에 있었는지를 함께 알림 */
  onGone: (_adId: string, _hadFocus: boolean) => void;
  /** 노출로 볼 만큼 보였을 때(카드마다 한 번, 같은 광고 거르기는 호출자) */
  onSeen?: ((_adId: string) => void) | undefined;
  /** 상세 첫 사진과 잇는 hero 키(피드 자리마다 다름, spotHeroKey) */
  heroKey: string;
  /** 카드를 눌러 상세로 갈 때 */
  onOpen: (_ad: FeedAd) => void;
  /** 카드에 손가락이 닿을 때(상세 미리 받기) */
  onPrefetch?: ((_ad: FeedAd) => void) | undefined;
  /** false면 상세 대신 카드를 눌러 외부 링크를 엶(BUNCH_SPOT_DETAIL_ENABLED, #896) */
  detailEnabled?: boolean | undefined;
  /** false면 하트를 숨김(BUNCH_SPOT_LIKE_ENABLED, #871) */
  likeEnabled?: boolean | undefined;
  /** 외부 링크를 열 때(클릭 기록) */
  onLinkOpen?: ((_adId: string) => void) | undefined;
}) {
  const { picked: isPicked, pick } = useAdPick(ad);
  const like = useAdLike(ad);
  const hide = useHideAdMutation();
  const reducedMotion = useReducedMotion();
  const [hidden, setHidden] = useState(false);
  const [collapsing, setCollapsing] = useState(false);
  // 시트가 다 닫힌 뒤에 받는 중 문구를 채움(닫히는 동안 배경의 알림은 읽히지 않음)
  const [sheetClosed, setSheetClosed] = useState(true);
  const openOverlay = useScreenOverlay();
  const cardRef = useRef<HTMLElement>(null);
  const lastLinkTap = useRef(0);

  // 더보기 버튼이 사라지므로 초점을 숨김 카드로 옮김(응답을 기다리는 사이 다른 곳으로 옮겼으면 그대로)
  useEffect(() => {
    if (!hidden) return;
    const active = document.activeElement;
    if (!active || active === document.body) cardRef.current?.focus();
  }, [hidden]);

  useEffect(() => {
    if (!hidden) return;
    const timer = setTimeout(() => setCollapsing(true), HIDDEN_NOTICE_MS);
    return () => clearTimeout(timer);
  }, [hidden]);

  useEffect(() => {
    if (!collapsing) return;
    const timer = setTimeout(
      () => onGone(ad.id, cardRef.current?.contains(document.activeElement) ?? false),
      reducedMotion ? 0 : COLLAPSE_MS,
    );
    return () => clearTimeout(timer);
  }, [ad.id, collapsing, onGone, reducedMotion]);

  // 숨긴 카드는 세지 않음
  const seenRef = useSeenFor<HTMLElement>(() => onSeen?.(ad.id), !hidden && onSeen !== undefined);

  // 확인하면 바로 보내고(닫히는 중 화면을 떠나도 숨기기로 정한 것은 보냄), 시트가 다 닫힌 뒤 성공했으면 숨김 안내로 바꿈
  // 실패 안내는 mutation의 공통 토스트. 받는 동안 더보기는 무시하고 카드는 aria-busy와 상태 문구로 알림
  const openHideConfirm = () => {
    if (hide.isPending) return;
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
      // 시트가 다 닫힌 뒤 숨겨 초점이 더보기 버튼을 거쳐 숨김 카드로 옮겨 가게 함
      () => {
        setSheetClosed(true);
        void result?.then((done) => done && setHidden(true));
      },
    );
  };

  // 상세가 꺼져 있으면 이전처럼 외부 링크를 엶(쉘은 앱 밖 이동을 가로채 앱 밖 브라우저로, 브라우저는 새 탭)
  const linkUrl = ad.linkUrl;
  const linkOpen = linkUrl
    ? {
        label: text.adLinkLabel(ad.title, !isNativeShell()),
        onClick: () => {
          const now = Date.now();
          if (now - lastLinkTap.current < LINK_TAP_GUARD_MS) return;
          lastLinkTap.current = now;
          onLinkOpen?.(ad.id);
          if (isNativeShell()) window.location.assign(linkUrl);
          else window.open(linkUrl, '_blank', 'noopener,noreferrer');
        },
      }
    : undefined;
  const detailOpen = {
    label: text.spotOpenLabel(ad.title),
    onClick: () => onOpen(ad),
    onPointerDown: () => onPrefetch?.(ad),
  };

  return (
    // 높이를 0으로 접고 목록 간격(32)만큼 위로 당겨, 항목이 빠질 때 아래 내용이 튀지 않게 함
    <li
      className={cn(
        // 상세에서 돌아오는 hero 사진(SSGOI 복사본)이 아래 카드에 가리지 않게 그동안만 위로 올림(번들 카드와 같음)
        'has-data-ssgoi-crossfade:relative has-data-ssgoi-crossfade:z-1',
        'grid grid-rows-[1fr] transition-[grid-template-rows,opacity,margin-top] duration-400 ease-out motion-reduce:transition-none',
        collapsing && '-mt-s14 grid-rows-[0fr] opacity-0',
      )}
    >
      <p role="status" className="sr-only">
        {hide.isPending && sheetClosed ? text.adHiding : null}
      </p>
      {/* 같은 위치의 카드로 바꿔 알림 영역을 유지해 숨김 안내가 낭독되게 함 */}
      <div className={cn('min-h-0', hidden && 'overflow-hidden')}>
        {hidden ? (
          <AdPhotoCard
            ref={cardRef}
            state="hidden"
            title={ad.title}
            // 초점 낭독에 밀려 알림이 안 읽혀도 결과가 전달되게 이름에 안내를 포함
            aria-label={text.adHiddenCardLabel(ad.title)}
          />
        ) : (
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
            onMore={openHideConfirm}
            ref={seenRef}
            // 숨기는 중에는 열지 않음. 카드에 손가락이 닿을 때 상세를 미리 받기 시작
            open={hide.isPending ? undefined : detailEnabled ? detailOpen : linkOpen}
            heroKey={heroKey}
            aria-busy={hide.isPending || undefined}
          />
        )}
        {hidden || !likeEnabled ? null : (
          // Figma `13282:57518`: 카드 아래 10, 번들 카드 아래 줄과 같은 높이 24(말풍선·참여 멤버 없음)
          <div className="pt-s5 flex">
            <LikeButton
              liked={like.liked}
              count={ad.likeCount}
              label={text.spotLikeLabel(ad.title)}
              // 숨기는 중에는 곧 사라질 카드라 받지 않음(카드 열기와 같은 조건)
              disabled={hide.isPending}
              onClick={like.toggle}
            />
          </div>
        )}
      </div>
    </li>
  );
}
