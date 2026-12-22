import gsap from 'gsap';
import type { StageLayout } from '@/lib/stageLayout';
import { easeInOut } from '@/lib/progress';
import { addTyping } from '../09-people/typing';
import { BLOCK_SIZE, BLOCKS, CTA_TIME } from './ctaLayout';

const easeOutCubic = (time: number) => 1 - (1 - time) ** 3;

/**
 * 블록이 떨어지는 곡선. 위치 = -(높이 + 떨어지는 거리) × (1 - 곡선)이고, 착지 직전(60% 이후)에 `bounce`px 튕김.
 * 튕김을 거리에 대한 비율로 바꿔 곡선에 더함(프로토타입 계산식)
 */
const dropEase = (distance: number, bounce: number) => (time: number) => {
  if (time >= 1) return 1;
  const bounceAt = time > 0.6 ? Math.sin(((time - 0.6) / 0.4) * Math.PI) * bounce : 0;
  return easeOutCubic(time) + (bounceAt * (1 - time)) / distance;
};

/** 10 CTA. 검은 화면이 완성되면 시간으로 재생되는 장면(초 단위). 문구, 제목, 버튼, 블록, Contact 순 */
export function createCtaTimeline(root: Element, layout: StageLayout) {
  const find = (name: string) => [...root.querySelectorAll(`[data-cta="${name}"]`)];
  const time = CTA_TIME[layout];
  const [title] = find('title');
  const timeline = gsap
    .timeline({ paused: true, defaults: { ease: easeInOut } })
    .set(find('block'), { opacity: 0, immediateRender: true }, 0)
    // 버튼과 연락처는 나타나기 시작할 때부터 누를 수 있음(키보드 포커스는 막지 않음)
    .set(
      [...find('button'), ...find('contact')],
      { pointerEvents: 'none', immediateRender: true },
      0,
    )
    .fromTo(find('sub'), { opacity: 0 }, { opacity: 1, duration: time.sub[1] }, time.sub[0]);

  if (layout === 'desktop') {
    addTyping(timeline, title, {
      cursorAt: time.cursor,
      from: time.title[0],
      length: time.title[1],
    });
  } else {
    // 모바일은 타이핑 없이 문장 전체가 나타남(모바일 화면설계서)
    timeline.fromTo(
      title ?? [],
      { opacity: 0 },
      { opacity: 1, duration: time.title[1] },
      time.title[0],
    );
  }

  timeline
    .set(find('button'), { pointerEvents: 'auto' }, time.button[0])
    .fromTo(
      find('button'),
      { opacity: 0, scale: 0.94 },
      { opacity: 1, scale: 1, duration: time.button[1] },
      time.button[0],
    );

  const { from, gap, length, drop, bounce } = time.blocks;
  find('block').forEach((block, index) => {
    const place = BLOCKS[layout][index];
    if (!place) return;
    const distance = place.y + drop;
    const at = from + place.slot * gap;
    timeline
      .set(block, { opacity: 1 }, at)
      .fromTo(
        block,
        { yPercent: (-distance / BLOCK_SIZE[layout]) * 100 },
        { yPercent: 0, duration: length, ease: dropEase(distance, bounce) },
        at,
      );
  });

  return timeline
    .set(find('contact'), { pointerEvents: 'auto' }, time.contact[0])
    .fromTo(
      find('contact'),
      { opacity: 0 },
      { opacity: 1, duration: time.contact[1] },
      time.contact[0],
    );
}
