import gsap from 'gsap';
import type { StageLayout } from '@/lib/stageLayout';
import { createPopPlacer } from './placePopScene';
import { POP_STEP } from './popMotion';

/** 03 팝 카드. 카드·폰·박스는 서로 이어진 값이 많아 시각마다 한 번에 계산 */
export function createPopTimeline(root: HTMLElement, layout: StageLayout) {
  const scene = root.querySelector('[data-pop="scene"]');
  const copy = root.querySelector('[data-pop="copy"]');
  const place = createPopPlacer(root, layout);
  const { start, end } = POP_STEP;
  let current: number = start;
  const clock = {
    step(next?: number) {
      if (next === undefined) return current;
      current = next;
      place(next);
      return next;
    },
  };

  return gsap
    .timeline({ defaults: { ease: 'power2.inOut' } })
    .set(scene, { autoAlpha: 0 }, 0)
    .set(scene, { autoAlpha: 1 }, start)
    .fromTo(
      clock,
      { step: start },
      { step: end, duration: end - start, ease: 'none', immediateRender: false },
      start,
    )
    .set(scene, { autoAlpha: 0 }, end)
    .fromTo(copy, { opacity: 0, yPercent: 16 }, { opacity: 1, yPercent: 0, duration: 0.5 }, 6.8)
    .to(copy, { opacity: 0, yPercent: -270, duration: 0.8 }, 8.8);
}
