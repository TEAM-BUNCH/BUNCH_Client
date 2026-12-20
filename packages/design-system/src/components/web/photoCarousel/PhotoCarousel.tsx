'use client';

import type { ComponentProps, ReactNode } from 'react';
import { cn } from '../../../utils';
import { PageCounter } from '../pageCounter';
import { PhotoSlide } from './PhotoSlide.internal';

export type PhotoCarouselItem = {
  src: string;
  alt?: string | undefined;
  /** 사진을 받는 동안 칸 배경에 먼저 보일 이미지(이미 받은 같은 사진의 다른 주소, 받지 못하면 스켈레톤 색) */
  placeholderSrc?: string | undefined;
};

export type PhotoCarouselProps<TPhoto extends PhotoCarouselItem = PhotoCarouselItem> = Omit<
  ComponentProps<'div'>,
  'children'
> & {
  /** 사진 목록(순서대로 좌우로 넘김) */
  photos: readonly TPhoto[];
  /** 사진 묶음의 접근성 이름(예: 「번들 사진」, 「장소 사진」). 묶음이 초점을 받아 방향키로 넘김 */
  label: string;
  /** 사진마다 위에 얹을 내용(순번 아래 층). 예: 번들 상세의 pick 얼굴 */
  renderOverlay?: ((_photo: TPhoto, _index: number) => ReactNode) | undefined;
  /**
   * 화면 전환에서 다른 화면의 같은 키 요소와 이어 그릴 공유 요소 키(앱의 SSGOI hero)
   * 첫 사진에 `data-hero-exit-key`를 붙이고, 그 사진만 `decoding` 없이 그림(async면 복사본이 decode 전까지 빔, #573)
   */
  heroKey?: string | undefined;
  /**
   * 첫 사진을 받는 순서. true: 다른 이미지보다 먼저(LCP), false: 화면에 다가올 때
   * 없으면 첫 사진은 바로, 나머지는 다가올 때
   */
  priority?: boolean | undefined;
};

/**
 * 사진 넘김(Figma `Bunch Spot Photo Card`, `Bundle Photo` 상세): 4:5 둥근 사진 카드를 좌우로 넘기고 다음 사진 일부가 오른쪽에 보임
 * 사진마다 오른쪽 아래에 「현재/전체」, 1장이면 숨김. 불러오지 못한 사진은 칸 바탕(회색)만 보임
 */
export const PhotoCarousel = <TPhoto extends PhotoCarouselItem>({
  photos,
  label,
  renderOverlay,
  heroKey,
  priority,
  className,
  ...props
}: PhotoCarouselProps<TPhoto>) => {
  const total = photos.length;

  return (
    <div
      {...props}
      // 묶음 이름은 필수인 label이 정함(호출자 aria-label보다 우선)
      role="group"
      aria-label={label}
      // 목록 자체에 초점을 줘 방향키로 넘김(사진마다 Tab이 멈추지 않음)
      // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- 누를 것 없는 가로 스크롤 영역을 키보드로 넘기려면 초점 필요(axe scrollable-region-focusable)
      tabIndex={0}
      className={cn(
        // 카드 폭 = 화면 - 좌우 16, 카드 사이 8이라 옆 사진이 살짝 보임(Figma `5367:109055`, `13127:50426`)
        'focus-visible:outline-border-brand gap-s4 px-padding-p8 scroll-px-padding-p8 flex snap-x snap-mandatory scrollbar-none overflow-x-auto overscroll-x-contain focus-visible:outline-2 focus-visible:-outline-offset-2',
        className,
      )}
    >
      {photos.map((photo, index) => (
        <PhotoSlide
          // 순서로 둠: 주소로 두면 미리보기 → 원본으로 바뀔 때 칸이 새로 생겨 디코딩 전 한 프레임 빔(#678)
          key={index}
          photo={photo}
          first={index === 0}
          heroKey={heroKey}
          priority={priority}
          data-hero-exit-key={index === 0 ? heroKey : undefined}
          className="rounded-r10"
        >
          {renderOverlay?.(photo, index)}
          {total > 1 ? (
            <PageCounter
              current={index + 1}
              total={total}
              className="right-padding-p8 bottom-padding-p8 pointer-events-none absolute"
            />
          ) : null}
        </PhotoSlide>
      ))}
    </div>
  );
};
