import gsap from 'gsap';
import type { StageLayout } from '@/lib/stageLayout';
import { PREPAINT, PREPAINT_FROM } from '@/constants/prepaint';
import { easeInOut } from '@/lib/progress';
import { FEATURE_STEP } from './featureLayout';

const { appear, settled, leave } = FEATURE_STEP;
const ENTER = settled - appear;

type CardMotion = { start: number[]; play: number[]; duration: number; stagger: number };

// 프로토타입 값. 등장과 재생은 들어오는 구간의 몇 배 지점, 퇴장은 step
const CARD_MOTION: Record<StageLayout, CardMotion> = {
  desktop: {
    start: [0.3, 0.42, 0.54, 0.66],
    play: [0.57, 0.69, 0.81, 0.93],
    duration: 0.45,
    stagger: 0.094,
  },
  // 네 번째 카드의 등장과 아래 두 카드의 재생은 묶음이 올라가 화면에 들어온 뒤
  mobile: {
    start: [0.22, 0.28, 0.34, 0.52],
    play: [0.32, 0.4, 0.62, 0.8],
    duration: 0.16,
    stagger: 0,
  },
};
const STACK = { start: 0.38, duration: 0.52 };
const LEAVE_DURATION = 0.86;

/** 카드가 올라간 거리의 45%에서 다 사라지는 곡선 */
const fadeEase = (progress: number) => easeInOut(Math.min(1, easeInOut(progress) / 0.45));

/** 06 기능 카드의 등장·퇴장. `data-play`는 마우스가 없는 화면에서 카드 안의 움직임을 시작하는 신호 */
export function createFeatureTimeline(root: HTMLElement, layout: StageLayout) {
  const scene = root.querySelector('[data-feature="scene"]');
  const stack = root.querySelector('[data-feature="stack"]');
  const cards = gsap.utils.toArray<HTMLElement>(root.querySelectorAll('[data-feature="card"]'));
  const { start, play, duration, stagger } = CARD_MOTION[layout];

  const timeline = gsap
    .timeline({ defaults: { ease: 'power2.inOut' } })
    .set(cards, { '--rise': PREPAINT.opacity }, PREPAINT_FROM.video)
    .set(cards, { '--rise': 0 }, PREPAINT.until)
    .set(scene, { pointerEvents: 'none' }, 0)
    .set(scene, { pointerEvents: 'auto' }, appear)
    .set(scene, { pointerEvents: 'none' }, leave);

  if (layout === 'mobile') {
    timeline.fromTo(
      stack,
      { '--stack': 0 },
      { '--stack': 1, duration: STACK.duration * ENTER },
      appear + STACK.start * ENTER,
    );
  }

  cards.forEach((card, index) => {
    const enterAt = appear + (start[index] ?? 0) * ENTER;
    const leaveAt = leave + index * stagger;

    timeline
      .fromTo(
        card,
        { '--rise': 0 },
        { '--rise': 1, duration: duration * ENTER, ease: 'power2.out' },
        enterAt,
      )
      .set(card, { attr: { 'data-play': 'on' } }, appear + (play[index] ?? 0) * ENTER)
      .fromTo(card, { '--exit': 0 }, { '--exit': 1, duration: LEAVE_DURATION }, leaveAt)
      .fromTo(
        card,
        { '--fade': 0 },
        { '--fade': 1, duration: LEAVE_DURATION, ease: fadeEase },
        leaveAt,
      );
  });

  return timeline;
}
