'use client';

import { useRef, type CSSProperties, type ReactNode } from 'react';
import type { StageLayout } from '@/lib/stageLayout';
import { useStageLayout } from '@/hooks/useStageLayout';
import { getScrollScreens } from '@/lib/scrollPace';
import { IntroGrid } from '../01-intro/IntroGrid';
import { IntroLogo } from '../01-intro/IntroLogo';
import { ScrollHint } from '../01-intro/ScrollHint';
import { StillCarousel } from '../02-carousel/CarouselScene';
import { StillPopScene } from '../03-hero/PopScene';
import { StillRingScene } from '../04-ring/RingScene';
import { StillVideoScene } from '../05-video/VideoScene';
import { FEATURE_STILL_HEIGHT } from '../06-features/featureLayout';
import { StillFeatureScene } from '../06-features/FeatureScene';
import { StillBundleScene } from '../07-steps/BundleScene';
import { StillDailyScene } from '../08-daily/DailyScene';
import { StillPeopleScene } from '../09-people/PeopleScene';
import { StillCtaScene } from '../10-cta/CtaScene';
import { PhotoScenes } from './PhotoScenes';
import { useSceneScroll } from './useSceneScroll';

const SCROLL_LENGTH = {
  '--mobile-screens': getScrollScreens('mobile'),
  '--desktop-screens': getScrollScreens('desktop'),
} as CSSProperties;

const SCREEN_HEIGHT: Record<StageLayout, string> = { desktop: '100svh', mobile: '100svh' };
const STEPS_HEIGHT: Record<StageLayout, string> = { desktop: '400svh', mobile: '400svh' };
const DAILY_HEIGHT: Record<StageLayout, string> = { desktop: '200svh', mobile: '200svh' };

const STILL_SCENES = [
  { StillScene: StillCarousel, height: SCREEN_HEIGHT },
  { StillScene: StillPopScene, height: SCREEN_HEIGHT },
  { StillScene: StillRingScene, height: SCREEN_HEIGHT },
  { StillScene: StillVideoScene, height: SCREEN_HEIGHT },
  { StillScene: StillFeatureScene, height: FEATURE_STILL_HEIGHT },
  { StillScene: StillBundleScene, height: STEPS_HEIGHT },
  { StillScene: StillDailyScene, height: DAILY_HEIGHT },
  { StillScene: StillPeopleScene, height: SCREEN_HEIGHT },
  { StillScene: StillCtaScene, height: SCREEN_HEIGHT },
];

/** 시안 화면을 가운데에 두는 기준 틀. 창이 더 넓으면 넘치는 부분까지 표시 */
function StageFrame({ children }: { children: ReactNode }) {
  return (
    <div className="unit-stage desktop:h-900 desktop:w-1440 absolute top-[50svh] left-1/2 h-812 w-375 -translate-1/2">
      {children}
    </div>
  );
}

/** 스크롤하는 동안 화면은 제자리에 있고 안의 장면이 바뀌는 영역 */
export function Stage() {
  const rootRef = useRef<HTMLDivElement>(null);
  const { layout, isStill } = useStageLayout();
  const movingLayout = isStill ? null : layout;
  const getStep = useSceneScroll(rootRef, movingLayout);

  return (
    <>
      <div
        ref={rootRef}
        style={SCROLL_LENGTH}
        className="desktop:h-[calc(var(--desktop-screens)*100svh+100lvh)] motion-reduce:desktop:h-svh relative h-[calc(var(--mobile-screens)*100svh+100lvh)] motion-reduce:h-svh"
      >
        {/* 주소창이 접혀도 아래가 비지 않게 lvh까지 그리고, 배치는 주소창이 펼쳐진 svh 기준. 고대비 모드에서도 그림이 보이도록 색 유지 */}
        <div className="bg-surface-inversed-strong text-text-inversed sticky top-0 h-lvh overflow-hidden forced-color-adjust-none motion-reduce:h-svh">
          <StageFrame>
            {movingLayout && <IntroGrid key={`grid-${movingLayout}`} layout={movingLayout} />}
            <IntroLogo />
            {movingLayout && (
              <PhotoScenes key={`photos-${movingLayout}`} layout={movingLayout} getStep={getStep} />
            )}
          </StageFrame>
          <div className="pointer-events-none absolute inset-x-0 top-0 h-svh">
            <ScrollHint />
          </div>
        </div>
      </div>
      {/* 동작 줄이기에서는 장면을 스크롤로 잇지 않고 한 화면씩 차례로 놓음 */}
      {isStill &&
        layout &&
        STILL_SCENES.map(({ StillScene, height }, index) => (
          <div
            key={index}
            style={{ height: height[layout] }}
            className="bg-surface-inversed-strong text-text-inversed relative overflow-hidden forced-color-adjust-none"
          >
            <StageFrame>
              <StillScene layout={layout} />
            </StageFrame>
          </div>
        ))}
    </>
  );
}
