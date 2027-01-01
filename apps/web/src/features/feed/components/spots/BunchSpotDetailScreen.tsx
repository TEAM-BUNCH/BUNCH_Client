'use client';

import {
  Badge,
  ButtonLink,
  Header,
  FillMapPinSmallIcon,
  LineDotsLargeIcon,
  PlacePickButton,
} from '@app/design-system';
import { BundleAuthorInfo, LikeButton, PhotoCarousel } from '@app/design-system/web';
import { useId } from 'react';
import { HeaderBackButton } from '@/shared/components/layout/HeaderBackButton';
import { HeaderIconButton } from '@/shared/components/layout/HeaderIconButton';
import { PageShell } from '@/shared/components/layout/PageShell';
import { LATE_OVERLAY_MS, PageLoading } from '@/shared/components/loading/PageLoading';
import type { FeedAd } from '../../lib/types';
import { FEED_MESSAGES as text } from '../../constants/messages';
import { usePhotoPinchZoom } from '../../hooks/usePhotoPinchZoom';

type BunchSpotDetailScreenProps = {
  ad: FeedAd;
  /** 첫 사진의 hero 키(피드에서 누른 자리와 같은 값, 주소로 바로 열면 짝 없는 값) */
  heroKey: string;
  /** 받는 중(카드 데이터로 먼저 그림): 본문은 누를 수 없게 inert, 「길찾기」·소개글은 받은 뒤. 헤더 더보기는 광고 ID만 있으면 돼 받는 중에도 눌림 */
  loading: boolean;
  /** 콕하기 상태와 누름(카드와 같은 로직, useAdPick) */
  picked: boolean;
  onPick: () => void;
  /** 좋아요 상태와 누름(카드와 같은 로직, useAdLike). 수는 `ad.likeCount` */
  liked: boolean;
  onLike: () => void;
  onBack: () => void;
  /** 헤더 더보기(숨기기 확인 시트) */
  onMore: () => void;
  /** 숨기는 중과 숨긴 뒤 떠날 때까지: 화면을 막고 알림 */
  hiding: boolean;
  /** 「길찾기」를 새 탭으로 여는지(브라우저). 앱 쉘은 같은 창 이동을 쉘이 앱 밖으로 엶 */
  directionsNewTab: boolean;
};

/**
 * BUNCH SPOT 상세(기능명세서 6.1.8, IMP-001·005): 프로필 줄 → 장소명·한 줄 소개·위치·태그 → 사진 → 소개글 카드 → 하트 + 좋아요 수, 아래 고정 「길찾기」
 * 하트는 받은 뒤에 보임(진입 때 받은 최신 좋아요 수, 6.1.8 상세 6)
 * 받는 중과 받은 뒤가 같은 노드를 이어 써, 피드 카드가 첫 사진 자리로 옮겨 오는 hero 도중 사진 칸이 새로 생기지 않음(번들 상세 #732와 같음)
 */
export function BunchSpotDetailScreen({
  ad,
  heroKey,
  loading,
  picked,
  onPick,
  liked,
  onLike,
  onBack,
  onMore,
  hiding,
  directionsNewTab,
}: BunchSpotDetailScreenProps) {
  const titleId = useId();
  const photosRef = usePhotoPinchZoom();
  const directions = !loading && ad.linkUrl ? ad.linkUrl : undefined;

  return (
    <PageShell
      header={
        <Header
          leading={<HeaderBackButton onClick={onBack} />}
          // Figma `13282:53783`: 오른쪽 `Line/Icon-L/dots`
          trailing={
            <HeaderIconButton label={text.spotMore} onClick={onMore}>
              <LineDotsLargeIcon aria-hidden />
            </HeaderIconButton>
          }
        />
      }
      bottom={
        directions ? (
          // Figma `13128:48877`: 위 테두리, 위 12·아래 6(그 아래 Safe Area는 AppFrame)
          <div className="border-border-tertiary pt-padding-p6 pb-s3 px-padding-p8 border-t">
            <ButtonLink
              href={directions}
              target={directionsNewTab ? '_blank' : undefined}
              rel={directionsNewTab ? 'noopener noreferrer' : undefined}
              className="w-full"
            >
              {text.spotDirections}
              {directionsNewTab ? (
                <span className="sr-only">, {text.spotDirectionsNewTab}</span>
              ) : null}
            </ButtonLink>
          </div>
        ) : undefined
      }
    >
      <p role="status" className="sr-only">
        {hiding ? text.adHiding : loading ? text.spotLoading : ''}
      </p>
      {/* 되돌릴 수 없어 누르기는 바로 막고, 덮개는 오래 걸릴 때만 보임. 실패하면 걷히고 보던 화면 그대로 */}
      {hiding ? <PageLoading delayMs={LATE_OVERLAY_MS} blockWhileDelayed /> : null}
      {/* 받는 중에는 제목도 inert 안: 화면 진입 초점(RouteFocus)이 건너뛰고 inert가 빠지면 제목으로 감 */}
      <div inert={loading ? true : undefined}>
        <BundleAuthorInfo
          variant="ad"
          imageSrc={ad.logoSrc}
          badge={text.spotBadge}
          tagline={text.spotTagline}
          actions={
            <PlacePickButton
              picked={picked}
              onClick={onPick}
              aria-describedby={titleId}
              className="w-22"
            />
          }
          // Figma `13127:51038`: 위 12, 아래는 다음 영역까지 2
          className="pt-padding-p6 pb-s1 px-padding-p8"
        />
        {/* Figma `13127:51760`: 장소명·한 줄 소개 묶음 → 10 → 위치·태그(사이 6) */}
        <div className="pt-padding-p8 pb-padding-p5 px-padding-p8 gap-s5 flex flex-col">
          <div className="text-text-secondary wrap-break-word">
            <h1 id={titleId} className="typography-heading-1-semibold">
              {ad.title}
            </h1>
            {ad.introduction ? (
              <p className="typography-body-4-regular">{ad.introduction}</p>
            ) : null}
          </div>
          {ad.location || (ad.tags && ad.tags.length > 0) ? (
            <div className="gap-s3 flex flex-col items-start">
              {ad.location ? (
                <p className="gap-s3 typography-body-3-regular text-text-tertiary flex items-center">
                  <FillMapPinSmallIcon aria-hidden className="text-icon-quaternary shrink-0" />
                  <span className="min-w-0 wrap-break-word">
                    <span className="sr-only">위치 </span>
                    {ad.location}
                  </span>
                </p>
              ) : null}
              {ad.tags && ad.tags.length > 0 ? (
                <ul className="gap-s2 flex w-full flex-wrap">
                  {ad.tags.map((tag, index) => (
                    // 태그 하나가 한 줄보다 길면 칩 안에서 말줄임(Badge는 한 줄 고정)
                    // Badge 기본 overflow-clip을 overflow-hidden으로 바꿈: clip에서 말줄임표를 그리는지 WebKit은 확인 전
                    <li key={`${tag}-${index}`} className="max-w-full min-w-0">
                      <Badge variant="weak" size="sm" className="block truncate overflow-hidden">
                        {tag}
                      </Badge>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}
        </div>
        {/* 피드 카드가 이 첫 사진 자리로 옮겨 옴(AppTransitions의 피드 → 상세 hero, 번들 상세와 같은 전환) */}
        <div ref={photosRef}>
          <PhotoCarousel
            photos={ad.photos.map((src) => ({ src }))}
            label={text.spotPhotos}
            heroKey={heroKey}
          />
        </div>
      </div>
      {!loading && ad.about ? (
        // Figma `13128:48818`: 위 24(아래 여백은 하트 줄의 위 24)
        <section aria-label={text.spotAboutLabel} className="pt-6">
          <p className="bg-surface-secondary rounded-r5 mx-padding-p8 p-padding-p8 typography-body-3-regular text-text-tertiary wrap-break-word whitespace-pre-line">
            {ad.about}
          </p>
        </section>
      ) : null}
      {loading ? null : (
        // Figma `13127:50439`: 위 24·아래 16·좌우 16
        <div className="pt-s12 pb-padding-p8 px-padding-p8 flex">
          <LikeButton
            liked={liked}
            count={ad.likeCount}
            aria-describedby={titleId}
            onClick={onLike}
          />
        </div>
      )}
    </PageShell>
  );
}
