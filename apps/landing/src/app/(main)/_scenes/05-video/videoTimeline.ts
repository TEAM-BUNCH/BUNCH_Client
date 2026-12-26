import gsap from 'gsap';
import type { StageLayout } from '@/lib/stageLayout';
import { PREPAINT, PREPAINT_FROM } from '@/constants/prepaint';
import { VIDEO_STEP } from './videoLayout';

/** 05 영상 박스의 등장, 확장, 퇴장. 프레임 재생은 `useVideoFrames`가 맡음 */
export function createVideoTimeline(root: HTMLElement, layout: StageLayout) {
  const scene = root.querySelector('[data-video="scene"]');
  const { appear, appeared, expand, end, leave, left } = VIDEO_STEP;

  return gsap
    .timeline({ defaults: { ease: 'power2.inOut' } })
    .set(scene, { '--rise': PREPAINT.opacity }, PREPAINT_FROM.video)
    .set(scene, { '--rise': 0 }, PREPAINT.until)
    .fromTo(scene, { '--rise': 0 }, { '--rise': 1, duration: appeared - appear }, appear)
    .fromTo(scene, { '--grow': 0 }, { '--grow': 1, duration: end - expand }, expand)
    .fromTo(scene, { '--leave': 0 }, { '--leave': 1, duration: left[layout] - leave }, leave);
}
