'use client';

import { useRef, type CSSProperties, type ReactNode } from 'react';
import type { StageLayout } from '@/lib/stageLayout';
import { useBottomOverscrollLock } from '@/hooks/useBottomOverscrollLock';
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
import { EdgeFade } from './EdgeFade';
import { PhotoScenes } from './PhotoScenes';
import { SceneOutline } from './SceneOutline';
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
  useBottomOverscrollLock();
  const movingLayout = isStill ? null : layout;
  const getStep = useSceneScroll(rootRef, movingLayout);

  return (
    <>
      <div
        ref={rootRef}
        style={SCROLL_LENGTH}
        className="desktop:h-[calc(var(--desktop-screens)*100svh+100dvh)] motion-reduce:desktop:h-svh relative flow-root h-[calc(var(--mobile-screens)*100svh+100dvh)] motion-reduce:h-svh"
      >
        {/* 무대는 lvh 높이, 보이는 영역은 아래 끝 기준 dvh. 배치는 주소창이 펼쳐진 svh 기준. 고대비 모드에서도 그림이 보이도록 색 유지.
            무대가 화면보다 긴 만큼은 위로 올려 아래 끝을 화면 아래에 맞춤. 위에 맞추면 주소창이 펼쳐진 채 끝까지 내릴 때 남는 길이만큼 장면이 밀려 올라감.
            올린 여백이 바깥으로 겹쳐 나가지 않게 부모는 flow-root */}
        <div className="bg-surface-inversed-strong text-text-inversed sticky top-[calc(100dvh-100lvh)] -mt-[calc(100lvh-100dvh)] h-lvh overflow-hidden forced-color-adjust-none motion-reduce:top-0 motion-reduce:mt-0 motion-reduce:h-svh">
          {/* 지금 보이는 화면 영역 */}
          <div className="absolute inset-x-0 bottom-0 h-dvh motion-reduce:inset-y-0 motion-reduce:h-auto">
            <StageFrame>
              {movingLayout && <IntroGrid key={`grid-${movingLayout}`} layout={movingLayout} />}
              <IntroLogo />
              {movingLayout && (
                <PhotoScenes
                  key={`photos-${movingLayout}`}
                  layout={movingLayout}
                  getStep={getStep}
                />
              )}
            </StageFrame>
            <div className="pointer-events-none absolute inset-x-0 top-0 h-svh">
              <ScrollHint />
            </div>
            <EdgeFade getStep={getStep} />
          </div>
        </div>
      </div>
      {!layout && <SceneOutline />}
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
