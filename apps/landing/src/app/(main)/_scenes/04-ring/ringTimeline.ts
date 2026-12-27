import gsap from 'gsap';
import type { StageLayout } from '@/lib/stageLayout';
import { PREPAINT } from '@/constants/prepaint';
import { RING_FRAME, RING_STEP } from './ringLayout';

const FRAME_HEIGHT: Record<StageLayout, number> = { desktop: 900, mobile: 812 };

/** 04 링과 문구의 등장·퇴장. 회전은 `useRing`이 맡음 */
export function createRingTimeline(root: HTMLElement, layout: StageLayout) {
  const scene = root.querySelector('[data-ring="scene"]');
  const { scale } = RING_FRAME[layout];
  const toPercent = (distance: number) => ((distance * scale) / FRAME_HEIGHT[layout]) * 100;
  const { prepare, prepared, appear, appeared, leave, end } = RING_STEP;

  return gsap
    .timeline({ defaults: { ease: 'power2.inOut' } })
    .set(scene, { opacity: PREPAINT.opacity }, prepare)
    .set(scene, { opacity: 0 }, prepared)
    .fromTo(
      scene,
      { opacity: 0, yPercent: toPercent(220) },
      { opacity: 1, yPercent: 0, duration: appeared - appear },
      appear,
    )
    .to(scene, { opacity: 0, yPercent: toPercent(-420), duration: end - leave }, leave);
}
