import type { CSSProperties, ReactNode } from 'react';
import Image, { type StaticImageData } from 'next/image';
import videoStill from '@/assets/videoStill.webp';
import videoStillMobile from '@/assets/videoStillMobile.webp';
import { stagePx, type StageLayout } from '@/lib/stageLayout';
import { useStartScale } from './useStartScale';
import { useVideoFrames } from './useVideoFrames';
import { getBoxClip, getCopyMove, getShade, getVideoCover, getVideoMove } from './videoLayout';
import { VIDEO_SOURCE } from './videoSource';

const VIDEO_LABEL = '휴대폰으로 번치를 보는 사람 앞에 친구들의 소식 카드가 떠오르는 영상';
const STILL_LABEL = `${VIDEO_LABEL}의 한 장면`;
const STILL: Record<StageLayout, StaticImageData> = {
  desktop: videoStill,
  mobile: videoStillMobile,
};

type VideoSceneProps = { layout: StageLayout; getStep: () => number };

/** 05 영상. 등장(`--rise`), 확장(`--grow`), 퇴장(`--leave`)은 타임라인이 정함 */
export function VideoScene({ layout, getStep }: VideoSceneProps) {
  const canvasRef = useVideoFrames(layout, getStep);

  return (
    <VideoFrame layout={layout} rise={0} grow={0}>
      <canvas
        ref={canvasRef}
        width={VIDEO_SOURCE[layout].width}
        height={VIDEO_SOURCE[layout].height}
        role="img"
        aria-label={VIDEO_LABEL}
        className="size-full"
      />
    </VideoFrame>
  );
}

/** 동작 줄이기에서 보이는 정지 화면. 영상이 화면을 채운 마지막 순간 */
export function StillVideoScene({ layout }: { layout: StageLayout }) {
  return (
    <VideoFrame layout={layout} rise={1} grow={1}>
      <Image src={STILL[layout]} alt={STILL_LABEL} fill unoptimized />
    </VideoFrame>
  );
}

type VideoFrameProps = { layout: StageLayout; rise: number; grow: number; children: ReactNode };

/** 창 전체를 덮는 틀과 그 안에서 커지는 박스, 박스 모서리를 따라가는 글자 */
function VideoFrame({ layout, rise, grow, children }: VideoFrameProps) {
  const sceneRef = useStartScale(layout);
  const textScale = layout === 'desktop' ? ' scale(calc(0.8 + 0.2 * var(--grow)))' : '';

  return (
    <div
      ref={sceneRef}
      data-video="scene"
      className="pointer-events-none absolute top-[calc(50%-50svh)] left-[calc(50%-50vw)] h-lvh w-screen"
      style={
        {
          '--rise': rise,
          '--grow': grow,
          '--leave': 0,
          '--start-scale': 1,
          '--start-shade': 1,
          opacity: 'calc(var(--rise) * (1 - var(--leave)))',
          transform: `translateY(calc((1 - var(--rise)) * ${stagePx(240)})) scale(calc(0.94 + 0.06 * var(--rise) + 0.04 * var(--leave)))`,
        } as CSSProperties
      }
    >
      <div
        className="bg-primitive-gray-900 absolute inset-0"
        style={{ clipPath: getBoxClip(layout) }}
      >
        <div
          className="absolute top-1/2 left-1/2 will-change-transform"
          style={{ ...getVideoCover(layout), transform: getVideoMove(layout) }}
        >
          {children}
        </div>
        <div className="absolute inset-x-0 will-change-transform" style={getShade(layout)} />
        <h2
          className="typography-title-3-medium desktop:typography-heading-1-medium absolute bottom-0 left-0 whitespace-nowrap will-change-transform"
          style={{ transform: getCopyMove(layout, 'title') }}
        >
          함께 보낸 하루,
          <br />
          함께 만드는 기록
        </h2>
        <p
          className="typography-body-3-regular text-primitive-gray-300 desktop:typography-body-1-regular desktop:right-0 desktop:left-auto desktop:origin-bottom-right desktop:text-right desktop:text-text-inversed absolute bottom-0 left-0 whitespace-nowrap will-change-transform"
          style={{ transform: getCopyMove(layout, 'text') + textScale }}
        >
          각자 찍은 사진을 모으고
          <br />
          그날의 이야기를 더해
          <br />
          하나의 번들을 완성해 보세요.
        </p>
        {/* 사라지며 밝기가 40%까지 어두워지는 효과 */}
        <div
          className="absolute inset-0 bg-black"
          style={{ opacity: 'calc(0.6 * var(--leave))' }}
        />
      </div>
    </div>
  );
}
