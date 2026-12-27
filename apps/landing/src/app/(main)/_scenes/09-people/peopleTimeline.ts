import gsap from 'gsap';
import type { StageLayout } from '@/lib/stageLayout';
import { PREPAINT, PREPAINT_FROM } from '@/constants/prepaint';
import { clamp, easeInOut } from '@/lib/progress';
import { MARK_ROWS, PEOPLE_PHASE, peopleStep } from './peopleLayout';
import { addTyping } from './typing';

const { photoShow, grow, cornerFrom, cursor, typing, marks, tiles } = PEOPLE_PHASE;
const span = ([from, until]: readonly [number, number]) => ({
  at: peopleStep(from),
  duration: peopleStep(until) - peopleStep(from),
});

// 커진 정도(easeInOut을 거친 값)가 `cornerFrom`을 넘는 진행도. 모서리는 여기서부터 줄어듦
const cornerStart = (() => {
  let progress = 0.5;
  for (let low = 0.5, high = 1, index = 0; index < 30; index += 1) {
    progress = (low + high) / 2;
    if (easeInOut(progress) < cornerFrom) low = progress;
    else high = progress;
  }
  return progress;
})();
const cornerAt = grow[0] + (grow[1] - grow[0]) * cornerStart;
// 남은 모서리 = 1 - easeInOut((커진 정도 - 0.85) / 0.15). 프로토타입 계산식을 그대로 곡선으로 씀
const cornerEase = (time: number) =>
  easeInOut(
    clamp((easeInOut(cornerStart + time * (1 - cornerStart)) - cornerFrom) / (1 - cornerFrom)),
  );

/** 09 소중한 사람들. 사진이 점에서 커지고, 마크가 줄마다 찍히며 제목이 나온 뒤 검은 타일이 화면을 덮음 */
export function createPeopleTimeline(root: HTMLElement, layout: StageLayout) {
  const find = (name: string) => [...root.querySelectorAll(`[data-people="${name}"]`)];
  const [title] = find('title');
  const sortedTiles = find('tile').sort(
    (first, second) =>
      Number(first.getAttribute('data-order')) - Number(second.getAttribute('data-order')),
  );
  const tileSpan = span(tiles);
  const tileLength = tileSpan.duration / sortedTiles.length;
  const tilesDone = peopleStep(tiles[1]);

  const timeline = gsap
    .timeline({ defaults: { ease: 'none' } })
    // 사진·마크·타일이 처음 나타날 때 멈추지 않도록 화면이 멈춰 있는 구간에서 옅게 미리 그려 둠
    .set(find('scene'), { opacity: PREPAINT.opacity }, PREPAINT_FROM.people)
    .set(find('photo'), { opacity: 1, '--photo-grow': 1 }, PREPAINT_FROM.people)
    .set(find('mark'), { opacity: 1 }, PREPAINT_FROM.people)
    .set(find('tile'), { opacity: 1, scale: 0.55 }, PREPAINT_FROM.people)
    .set(find('scene'), { opacity: 0 }, PREPAINT.until)
    .set(find('photo'), { opacity: 0, '--photo-grow': 0, '--photo-corner': 1 }, PREPAINT.until)
    .set(find('mark'), { opacity: 0, scale: 0.4 }, PREPAINT.until)
    .set(find('tile'), { opacity: 0, scale: 1 }, PREPAINT.until)
    .set(find('photo-image'), { scale: 1.15 }, 0)
    .set(find('dim'), { opacity: 0 }, 0)
    .set(find('tile'), { opacity: 0 }, 0)
    .set(find('scene'), { opacity: 1 }, span(photoShow).at)
    .fromTo(
      find('photo'),
      { opacity: 0 },
      { opacity: 1, ...span(photoShow), ease: easeInOut, immediateRender: false },
      span(photoShow).at,
    )
    .fromTo(
      find('photo'),
      { '--photo-grow': 0 },
      { '--photo-grow': 1, ...span(grow), ease: easeInOut, immediateRender: false },
      span(grow).at,
    )
    .fromTo(
      find('photo'),
      { '--photo-corner': 1 },
      {
        '--photo-corner': 0,
        ...span([cornerAt, grow[1]]),
        ease: cornerEase,
        immediateRender: false,
      },
      peopleStep(cornerAt),
    )
    .fromTo(
      find('photo-image'),
      { scale: 1.15 },
      { scale: 1, ...span(grow), ease: easeInOut, immediateRender: false },
      span(grow).at,
    );

  // 마크는 위 줄부터 한 줄씩. 한 줄이 자기 몫의 70% 동안 40%→100% 크기로 커지며 나타남
  const rowLength = marks.length / MARK_ROWS;
  for (let row = 0; row < MARK_ROWS; row += 1) {
    const from = marks.from + row * rowLength;
    const rowMarks = find('mark').filter((mark) => mark.getAttribute('data-row') === String(row));
    timeline.fromTo(
      rowMarks,
      { opacity: 0, scale: 0.4 },
      {
        opacity: 1,
        scale: 1,
        ...span([from, from + rowLength * marks.rowShare]),
        ease: easeInOut,
        immediateRender: false,
      },
      peopleStep(from),
    );
  }

  if (layout === 'desktop') {
    addTyping(timeline, title, {
      cursorAt: peopleStep(cursor),
      from: span(typing).at,
      length: span(typing).duration,
    });
  } else {
    // 모바일은 타이핑 없이 문장 전체가 나타남(모바일 화면설계서)
    timeline.fromTo(
      title ?? [],
      { opacity: 0 },
      { opacity: 1, ...span(typing), ease: easeInOut, immediateRender: false },
      span(typing).at,
    );
  }

  // 정해진 무작위 차례로 타일이 하나씩 55%→100% 크기로 차오름. 다 차면 사진을 내리고 10 CTA를 올림
  return (
    timeline
      .fromTo(
        sortedTiles,
        { opacity: 0 },
        { opacity: 1, duration: tileLength / 10, stagger: tileLength, immediateRender: false },
        tileSpan.at,
      )
      .fromTo(
        sortedTiles,
        { scale: 0.55 },
        {
          scale: 1,
          duration: tileLength,
          stagger: tileLength,
          ease: easeInOut,
          immediateRender: false,
        },
        tileSpan.at,
      )
      .fromTo(
        find('dim'),
        { opacity: 0 },
        { opacity: 1, duration: tileSpan.duration, ease: easeInOut, immediateRender: false },
        tileSpan.at,
      )
      // 타일이 덮는 동안 제목도 함께 사라짐
      .fromTo(
        title ?? [],
        { opacity: 1 },
        { opacity: 0, duration: tileSpan.duration, ease: easeInOut, immediateRender: false },
        tileSpan.at,
      )
      .set(find('scene'), { opacity: 0 }, tilesDone)
  );
}
