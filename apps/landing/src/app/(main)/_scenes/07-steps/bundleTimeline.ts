import gsap from 'gsap';
import type { StageLayout } from '@/lib/stageLayout';
import { PREPAINT, PREPAINT_FROM } from '@/constants/prepaint';
import { easeInOut, mix } from '@/lib/progress';
import { BUNDLE_STEP, BUNDLE_STEPS } from './bundleSteps';

const { line, phone, copy, dot, settled, turn, leave, end } = BUNDLE_STEP;

// 프로토타입 값(시안 px). `height`는 움직이는 틀의 높이, `listGap`은 문구 사이 거리
const MOTION: Record<
  StageLayout,
  {
    height: number;
    phoneRise: number;
    copyRise: number;
    phoneFrom: number;
    listGap: number;
    progress: number;
  }
> = {
  desktop: {
    height: 900,
    phoneRise: 260,
    copyRise: 60,
    phoneFrom: 105,
    listGap: 300,
    progress: 94,
  },
  mobile: { height: 812, phoneRise: 200, copyRise: 40, phoneFrom: 160, listGap: 120, progress: 60 },
};
const DIM = 0.35;
const FAINT = 0.25;
// 목록이 98% 넘어갔을 때(turnEase가 0.98이 되는 시각) 다음 단계 원을 채움
const MARK_ON = 0.963;

/** 스크롤을 절반은 그대로, 절반은 부드럽게 따라가는 곡선 */
const turnEase = (progress: number) => mix(progress, easeInOut(progress), 0.5);

/** 07 스텝의 등장, 세 번의 단계 전환, 퇴장 */
export function createBundleTimeline(root: HTMLElement, layout: StageLayout) {
  const find = (name: string) => root.querySelectorAll(`[data-bundle="${name}"]`);
  const { height, phoneRise, copyRise, phoneFrom, listGap, progress } = MOTION[layout];
  const toPercent = (distance: number) => (distance / height) * 100;
  const phones = [...find('phone')];
  const shades = [...find('shade')];
  const items = [...find('item')];
  const marks = [...find('mark')];
  const upcoming = phones.slice(1);
  // 모바일은 화면설계서에 따라 점이 번지지 않음
  const getBlur = (radius: number) => (layout === 'desktop' ? { filter: `blur(${radius}px)` } : {});

  const timeline = gsap
    .timeline({ defaults: { ease: 'power2.inOut' } })
    // 화면 밖의 폰, 점의 번짐, 문구의 마스크, 진행 선도 이때 함께 그려 둠
    .set(find('scene'), { opacity: PREPAINT.opacity }, PREPAINT_FROM.steps)
    .set(find('phones'), { opacity: 1, yPercent: 0 }, PREPAINT_FROM.steps)
    .set(upcoming, { yPercent: 0 }, PREPAINT_FROM.steps)
    .set(find('dot'), { opacity: 1, ...getBlur(7) }, PREPAINT_FROM.steps)
    .set(find('copy'), { opacity: 0.5 }, PREPAINT_FROM.steps)
    .set(find('progress'), { opacity: 1, scaleY: 1 }, PREPAINT_FROM.steps)
    .set(find('scene'), { opacity: 0 }, PREPAINT.until)
    .set(find('copy'), { opacity: 0 }, PREPAINT.until)
    .set(find('progress'), { opacity: 0, scaleY: 0 }, PREPAINT.until)
    .set(find('phones'), { opacity: 0 }, PREPAINT.until)
    .set(upcoming, { yPercent: phoneFrom }, PREPAINT.until)
    .set(find('dot'), { opacity: 0, ...getBlur(0) }, PREPAINT.until)
    .set(find('scene'), { opacity: 1 }, line)
    .fromTo(find('line'), { scaleY: 0 }, { scaleY: 1, duration: 0.62 }, line)
    .fromTo(
      find('phones'),
      { opacity: 0, yPercent: toPercent(phoneRise) },
      { opacity: 1, yPercent: 0, duration: 0.7, ease: 'power2.out' },
      phone,
    )
    .fromTo(
      find('copy'),
      { opacity: 0, yPercent: toPercent(copyRise) },
      { opacity: 1, yPercent: 0, duration: 0.62, ease: 'power2.out' },
      copy,
    )
    .fromTo(find('dot'), { opacity: 0, scale: 0.3 }, { opacity: 1, scale: 1, duration: 0.31 }, dot)
    .fromTo(
      find('progress'),
      { scaleY: 0, opacity: 0 },
      {
        scaleY: 1,
        opacity: 1,
        duration: turn * 0.76,
        ease: (time) => Math.min(1, (turnEase(time) * listGap) / progress),
      },
      settled + turn * 0.12,
    );

  BUNDLE_STEPS.slice(1).forEach((_, before) => {
    const next = before + 1;
    const at = settled + turn * (before + 0.12);
    const move = { duration: turn * 0.76, ease: turnEase };
    const toList = (index: number) => (-100 / BUNDLE_STEPS.length) * index;

    timeline
      .fromTo(
        phones[next] ?? [],
        { yPercent: phoneFrom },
        { yPercent: 0, ...move, ease: (time) => easeInOut(turnEase(time)) },
        at,
      )
      .fromTo(phones[before] ?? [], { scale: 1 }, { scale: 0.96, ...move }, at)
      .fromTo(shades[before] ?? [], { opacity: 0 }, { opacity: DIM, ...move }, at)
      .fromTo(
        find('list'),
        { yPercent: toList(before) },
        { yPercent: toList(next), ...move, immediateRender: before === 0 },
        at,
      )
      .fromTo(
        items[before] ?? [],
        { opacity: 1 },
        { opacity: FAINT, ...move, immediateRender: before === 0 },
        at,
      )
      .fromTo(items[next] ?? [], { opacity: FAINT }, { opacity: 1, ...move }, at)
      .set(marks[next] ?? [], { attr: { 'data-on': 'true' } }, at + move.duration * MARK_ON);
  });

  return timeline
    .to(find('scene'), { yPercent: toPercent(-700), duration: end - leave, ease: 'none' }, leave)
    .to(find('scene'), { opacity: 0, duration: 0.43 }, leave + 0.24)
    .to(find('phones'), { yPercent: toPercent(-320), duration: 0.63 }, leave)
    .to(find('copy'), { yPercent: toPercent(-260), duration: 0.52 }, leave + 0.16)
    .to(find('line'), { scaleY: 0, opacity: 0, duration: 0.43 }, leave)
    .to(find('progress'), { opacity: 0, duration: 0.29 }, leave)
    .to(
      find('dot'),
      {
        opacity: 0,
        scale: 3.4,
        duration: 0.31,
        ...getBlur(7),
      },
      leave,
    );
}
