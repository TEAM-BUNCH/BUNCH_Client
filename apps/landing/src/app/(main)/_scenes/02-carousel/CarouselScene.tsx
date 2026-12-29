import type { CSSProperties, ReactNode } from 'react';
import Image, { type StaticImageData } from 'next/image';
import hand from '@/assets/hand.webp';
import phoneFeed from '@/assets/phoneFeed.webp';
import { stagePx, type StageLayout } from '@/lib/stageLayout';
import type { CardStrip } from './useCardStrip';
import { CANVAS_AREA, CAROUSEL_FRAME } from './carouselLayout';
import { FeedCard } from './FeedCard';
import { PlainCards } from './PlainCards';

type CarouselSceneProps = { layout: StageLayout; strip: CardStrip };

/** 02 손·캐러셀. 시작 상태는 타임라인이 정함 */
export function CarouselScene({ layout, strip }: CarouselSceneProps) {
  const { canvasRef, plainCardsRef, activeIndex, isNear, isPlain } = strip;
  const { top, scale } = CAROUSEL_FRAME[layout];

  return (
    <>
      {/* 시안보다 넓은 창에서도 카드가 화면 끝까지 흐르도록 창 너비만큼 그림 */}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 w-screen -translate-x-1/2"
        style={{
          top: stagePx(top + CANVAS_AREA.top * scale),
          height: stagePx(CANVAS_AREA.height * scale),
        }}
      />
      <CarouselFrame layout={layout}>
        {isPlain && <PlainCards movingRef={plainCardsRef} />}
        <div data-carousel="phone" className="pointer-events-none invisible absolute inset-0">
          {isNear && <Phone activeIndex={activeIndex} />}
        </div>
      </CarouselFrame>
    </>
  );
}

/** 동작 줄이기에서 보이는 정지 화면 */
export function StillCarousel({ layout }: { layout: StageLayout }) {
  return (
    <CarouselFrame layout={layout}>
      <PlainCards />
      <Phone activeIndex={0} isStill />
    </CarouselFrame>
  );
}

/** 안쪽 좌표를 02 데스크톱 시안(1440×900)의 값으로 쓰는 틀. 모바일에서는 틀 전체를 줄임 */
function CarouselFrame({ layout, children }: { layout: StageLayout; children: ReactNode }) {
  const { left, top, scale } = CAROUSEL_FRAME[layout];

  return (
    <div
      className="absolute"
      style={
        { left: stagePx(left), top: stagePx(top), '--frame-px': stagePx(scale) } as CSSProperties
      }
    >
      <div className="unit-stage relative h-900 w-1440 [--stage-px:var(--frame-px)]">
        {children}
      </div>
    </div>
  );
}

function Phone(props: { activeIndex: number; isStill?: boolean }) {
  return (
    <div role="img" aria-label="번치 피드 화면이 켜진 휴대폰을 든 손">
      <PlacedImage src={phoneFeed} left={624} top={140} width={202.2} height={437.9} />
      <FeedCard {...props} />
      <PlacedImage src={hand} left={453.8} top={107.7} width={396.2} height={761.8} />
    </div>
  );
}

type PlacedImageProps = {
  src: StaticImageData;
  left: number;
  top: number;
  width: number;
  height: number;
};

function PlacedImage({ src, left, top, width, height }: PlacedImageProps) {
  return (
    <div
      className="absolute"
      style={{
        left: stagePx(left),
        top: stagePx(top),
        width: stagePx(width),
        height: stagePx(height),
      }}
    >
      <Image src={src} alt="" fill unoptimized fetchPriority="low" />
    </div>
  );
}
