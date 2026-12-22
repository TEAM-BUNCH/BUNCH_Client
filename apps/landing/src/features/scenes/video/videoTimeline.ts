import gsap from 'gsap';
import { PREPAINT } from '../lib/prepaint';
import { VIDEO_STEP } from './videoLayout';

/** 05 영상 박스의 등장과 확장. 프레임 재생은 `useVideoFrames`가 맡음 */
export function createVideoTimeline(root: HTMLElement) {
  const scene = root.querySelector('[data-video="scene"]');
  const { appear, appeared, expand, end } = VIDEO_STEP;

  return gsap
    .timeline({ defaults: { ease: 'power2.inOut' } })
    .set(scene, { '--rise': PREPAINT.opacity }, PREPAINT.from)
    .set(scene, { '--rise': 0 }, PREPAINT.until)
    .fromTo(scene, { '--rise': 0 }, { '--rise': 1, duration: appeared - appear }, appear)
    .fromTo(scene, { '--grow': 0 }, { '--grow': 1, duration: end - expand }, expand);
}
