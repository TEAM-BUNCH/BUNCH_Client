import { render, screen } from '@testing-library/react';
import gsap from 'gsap';
import { describe, expect, it } from 'vitest';
import { getScrollSegments } from '@/lib/scrollPace';
import { DailyScene } from '../08-daily/DailyScene';
import { createDailyTimeline } from '../08-daily/dailyTimeline';
import { PEOPLE_PHASE, PEOPLE_TITLE, peopleStep } from './peopleLayout';
import { PeopleScene, StillPeopleScene } from './PeopleScene';
import { createPeopleTimeline } from './peopleTimeline';

describe.each(['desktop', 'mobile'] as const)('소중한 사람들(%s)', (layout) => {
  const setup = () => {
    const { container } = render(
      <>
        <DailyScene layout={layout} />
        <PeopleScene layout={layout} />
      </>,
    );
    const all = (selector: string) => [...container.querySelectorAll(selector)];
    const read = (selector: string, property: string) =>
      all(selector).map((element) => Number(gsap.getProperty(element, property)));
    const scene = gsap
      .timeline({ paused: true })
      .add(createDailyTimeline(container, layout), 0)
      .add(createPeopleTimeline(container, layout), 0);

    return (progress: number) => {
      scene.time(peopleStep(progress));
      return {
        daily: read('[data-daily="scene"]', 'opacity')[0],
        scene: read('[data-people="scene"]', 'opacity')[0],
        grow: read('[data-people="photo"]', '--photo-grow')[0],
        corner: read('[data-people="photo"]', '--photo-corner')[0],
        zoom: read('[data-people="photo-image"]', 'scale')[0],
        marks: read('[data-people="mark"]', 'opacity'),
        markRows: all('[data-people="mark"]').map((mark) => Number(mark.getAttribute('data-row'))),
        title: read('[data-people="title"]', 'opacity')[0],
        typed: all('[data-people="title"] [data-typing="char"]').filter(
          (char) => gsap.getProperty(char, 'visibility') === 'visible',
        ).length,
        cursors: read('[data-people="title"] [data-typing="cursor"]', 'opacity').filter(Boolean)
          .length,
        tiles: read('[data-people="tile"]', 'opacity'),
        tileScales: read('[data-people="tile"]', 'scale'),
        dim: read('[data-people="dim"]', 'opacity')[0],
      };
    };
  };

  it('08이 사라진 뒤 가운데 점에서 사진이 화면 가득 커지고 모서리가 0이 된다', () => {
    const getState = setup();

    expect(getState(PEOPLE_PHASE.dailyFade[0]).daily).toBe(1);
    expect(getState(PEOPLE_PHASE.dailyFade[1]).daily).toBe(0);

    const start = getState(PEOPLE_PHASE.grow[0]);
    expect(start.grow).toBe(0);
    expect(start.corner).toBe(1);
    expect(start.zoom).toBeCloseTo(1.15);

    const middle = getState(0.6);
    expect(middle.grow).toBeGreaterThan(0.5);
    expect(middle.corner).toBe(1);

    const full = getState(PEOPLE_PHASE.grow[1]);
    expect(full.grow).toBe(1);
    expect(full.corner).toBe(0);
    expect(full.zoom).toBe(1);
  });

  it('픽셀 마크는 위 줄부터 한 줄씩 나타난다', () => {
    const getState = setup();
    const firstRowDone = PEOPLE_PHASE.marks.from + PEOPLE_PHASE.marks.length / 6;
    const { marks, markRows } = getState(firstRowDone);

    expect(marks).toHaveLength(48);
    marks.forEach((opacity, index) => expect(opacity).toBe(markRows[index] === 0 ? 1 : 0));
    expect(getState(PEOPLE_PHASE.typing[1]).marks.every((opacity) => opacity === 1)).toBe(true);
  });

  it('제목은 PC에서 한 글자씩 타이핑되고 커서는 하나만 보이며, 모바일은 한 번에 나타난다', () => {
    const getState = setup();
    const charCount = PEOPLE_TITLE.join('').length;
    const [from, until] = PEOPLE_PHASE.typing;

    if (layout === 'desktop') {
      expect(getState(PEOPLE_PHASE.cursor - 0.01).cursors).toBe(0);
      const half = getState((from + until) / 2);
      expect(half.typed).toBeGreaterThan(0);
      expect(half.typed).toBeLessThan(charCount);
      expect(half.cursors).toBe(1);
      expect(getState(until).typed).toBe(charCount);
    } else {
      expect(getState(from).title).toBe(0);
      expect(getState(until).title).toBe(1);
      expect(getState(until).cursors).toBe(0);
    }
  });

  it('검은 타일이 하나씩 차서 화면을 덮고, 되감으면 돌아온다', () => {
    const getState = setup();
    const [tilesFrom, tilesUntil] = PEOPLE_PHASE.tiles;

    const before = getState(tilesFrom);
    expect(before.tiles.every((opacity) => opacity === 0)).toBe(true);

    const half = getState((tilesFrom + tilesUntil) / 2).tiles.filter(Boolean).length;
    expect(half).toBeGreaterThan(0);
    expect(half).toBeLessThan(before.tiles.length);

    const done = getState(tilesUntil);
    expect(done.tiles.every((opacity) => opacity === 1)).toBe(true);
    expect(done.tileScales.every((scale) => scale === 1)).toBe(true);
    expect(before.dim).toBe(0);
    expect(done.dim).toBe(1);
    expect(before.title).toBe(1);
    expect(done.title).toBe(0);
    expect(done.scene).toBe(0);

    expect(getState(tilesFrom).tiles.every((opacity) => opacity === 0)).toBe(true);
  });

  it('사진부터 검은 타일까지는 스크롤이 3배 느린 구간 안에 있다', () => {
    const segments = getScrollSegments(layout);
    const [slowFrom, slowUntil] = PEOPLE_PHASE.slow.map(peopleStep) as [number, number];
    // scrollPace는 장면을 몰라 경계를 소수 둘째 자리 숫자로 적음
    const near = (value: number) => segments.find(({ until }) => Math.abs(until - value) < 0.005);
    const slow = near(slowUntil);
    const before = near(slowFrom);

    expect(slow && before).toBeTruthy();
    if (!slow || !before) return;
    const perStep = ({ from, until, screens }: typeof slow) => screens / (until - from);
    expect(perStep(slow) / perStep(before)).toBeCloseTo(3, 1);
  });
});

it('동작 줄이기에서는 사진과 마크, 제목이 다 나온 화면을 보인다', () => {
  render(<StillPeopleScene layout="desktop" />);

  expect(screen.getByRole('img', { name: '파란 하늘 아래 손을 맞잡은 두 사람' })).toBeTruthy();
  expect(screen.getByRole('heading', { level: 2, name: PEOPLE_TITLE.join(' ') })).toBeTruthy();
});
