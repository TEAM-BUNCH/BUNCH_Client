import { useGSAP } from '@gsap/react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { useCallback, useRef, type RefObject } from 'react';
import type { StageLayout } from '@/lib/stageLayout';
import { MEDIA_QUERY } from '@/constants/mediaQuery';
import { getScrollSegments } from '@/lib/scrollPace';
import { createIntroTimeline } from '../01-intro/introTimeline';
import { createCarouselTimeline } from '../02-carousel/carouselTimeline';
import { createPopTimeline } from '../03-hero/popTimeline';
import { createRingTimeline } from '../04-ring/ringTimeline';
import { createVideoTimeline } from '../05-video/videoTimeline';
import { createFeatureTimeline } from '../06-features/featureTimeline';
import { createBundleTimeline } from '../07-steps/bundleTimeline';
import { createDailyTimeline } from '../08-daily/dailyTimeline';
import { createPeopleTimeline } from '../09-people/peopleTimeline';

gsap.registerPlugin(useGSAP, ScrollTrigger);

// Lenis만 쓰면 휠 한 칸마다 장면 속도가 튀므로 scrub으로 한 번 더 고르게 함
// 멈추기까지의 시간은 프로토타입(남은 거리를 초당 4.5배 속도로 따라감)과 비슷한 값
const WHEEL_LERP = 0.1;
const SCRUB_SECONDS = 0.6;

const startSmoothWheel = () => {
  const lenis = new Lenis({ lerp: WHEEL_LERP });
  const tick = (seconds: number) => lenis.raf(seconds * 1000);

  lenis.on('scroll', () => ScrollTrigger.update());
  gsap.ticker.add(tick);
  gsap.ticker.lagSmoothing(0);

  return () => {
    gsap.ticker.remove(tick);
    gsap.ticker.lagSmoothing(500, 33);
    lenis.destroy();
  };
};

/** 스크롤한 만큼 장면을 진행하고, 지금 장면 시각을 읽는 함수를 반환. `layout`이 없으면 아무것도 하지 않음 */
export function useSceneScroll(rootRef: RefObject<HTMLElement | null>, layout: StageLayout | null) {
  const sceneRef = useRef<gsap.core.Timeline>(null);

  useGSAP(
    () => {
      const root = rootRef.current;
      if (!root || !layout) return;

      const isTouch = window.matchMedia(MEDIA_QUERY.touch).matches;
      const scene = gsap
        .timeline({ paused: true })
        .add(createIntroTimeline(root, layout), 0)
        .add(createCarouselTimeline(root, layout), 0)
        .add(createPopTimeline(root, layout), 0)
        .add(createRingTimeline(root, layout), 0)
        .add(createVideoTimeline(root, layout), 0)
        .add(createFeatureTimeline(root, layout), 0)
        .add(createBundleTimeline(root, layout), 0)
        .add(createDailyTimeline(root, layout), 0)
        .add(createPeopleTimeline(root, layout), 0);
      sceneRef.current = scene;
      const scroll = gsap.timeline({
        defaults: { ease: 'none', immediateRender: false },
        scrollTrigger: {
          trigger: root,
          start: 'top top',
          end: 'bottom bottom',
          scrub: SCRUB_SECONDS,
        },
      });

      getScrollSegments(layout).forEach(({ from, until, screens }) => {
        scroll.fromTo(scene, { time: from }, { time: until, duration: screens });
      });

      return isTouch ? undefined : startSmoothWheel();
    },
    { dependencies: [layout], revertOnUpdate: true },
  );

  return useCallback(() => sceneRef.current?.time() ?? 0, []);
}
