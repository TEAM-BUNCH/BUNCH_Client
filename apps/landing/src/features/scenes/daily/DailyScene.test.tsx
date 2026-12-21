import { render, screen } from '@testing-library/react';
import gsap from 'gsap';
import { describe, expect, it } from 'vitest';
import { getScrollSegments } from '../lib/scrollPace';
import { DAILY_CARDS, DAILY_PHASE, DAILY_STEP, DESKTOP_BAR_TURN } from './dailyLayout';
import { DailyScene, StillDailyScene } from './DailyScene';
import { createDailyTimeline } from './dailyTimeline';

describe.each(['desktop', 'mobile'] as const)('일상(%s)', (layout) => {
  const setup = () => {
    const { container } = render(<DailyScene layout={layout} />);
    const read = (name: string, property: string) =>
      [...container.querySelectorAll(`[data-daily="${name}"]`)].map((element) =>
        Number(gsap.getProperty(element, property)),
      );
    const timeline = createDailyTimeline(container, layout).pause();

    return (step: number) => {
      timeline.time(step);
      return {
        scene: read('scene', 'opacity')[0],
        sceneY: read('scene', 'yPercent')[0],
        phones: read('phone', 'opacity'),
        bars: read('bar', 'scaleX'),
        heads: read('head', 'opacity'),
        texts: read('text', 'opacity'),
        copies: read('copy', 'opacity'),
        tracks: [...read('track', 'scaleX').slice(0, 1), ...read('track', 'xPercent').slice(1)],
      };
    };
  };

  it('07이 사라지기 전에는 보이지 않고, 아래에서 올라와 자리 잡으면 01이 보인다', () => {
    const getState = setup();

    expect(getState(DAILY_STEP.enter - 0.5).scene).toBe(0);

    const arrived = getState(DAILY_STEP.arrive);
    expect(arrived.scene).toBe(1);
    expect(arrived.sceneY).toBe(0);
    expect(arrived.phones).toEqual([1, 0]);
    expect(arrived.bars[0]).toBeCloseTo(0.35);
    expect(arrived.bars[1]).toBe(0);
    if (layout === 'desktop') {
      expect(arrived.heads).toEqual([1, 0.4]);
      expect(arrived.texts).toEqual([1, 0]);
    } else {
      expect(arrived.copies).toEqual([1, 0]);
    }
  });

  it('멈춘 채 스크롤하면 진행 바가 차고 02로 넘어가며, 되감으면 01로 돌아온다', () => {
    const getState = setup();
    const first = getState(DAILY_STEP.arrive);
    const last = getState(DAILY_STEP.end);

    expect(last.phones).toEqual([0, 1]);
    expect(last.bars).toEqual([1, 1]);
    if (layout === 'desktop') {
      expect(last.heads).toEqual([0.4, 1]);
      expect(last.texts).toEqual([0, 1]);
    } else {
      expect(last.copies).toEqual([0, 1]);
    }
    expect(getState(DAILY_STEP.arrive)).toEqual(first);
  });

  it('모바일은 01 폰이 다 사라진 뒤 02 폰이 나타나 두 폰이 겹치지 않는다', () => {
    const getState = setup();
    const hold = DAILY_STEP.end - DAILY_STEP.arrive;
    const turnAt = DAILY_STEP.arrive + hold * DAILY_PHASE.turn.from;
    const turnLength = hold * DAILY_PHASE.turn.length;
    const visibleBoth = Array.from({ length: 21 }, (_, index) => {
      const [first = 0, second = 0] = getState(turnAt + (turnLength * index) / 20).phones;
      return first > 0 && second > 0;
    });

    expect(visibleBoth.some(Boolean)).toBe(layout === 'desktop');
  });

  it('PC 진행 바는 지금 단계의 폰 끝에 맞춰 01에서 02로 옮겨 간다', () => {
    const getState = setup();
    const shifted = layout === 'desktop';

    expect(getState(DAILY_STEP.arrive).tracks).toEqual([1, 0]);
    const [scale, shift] = getState(DAILY_STEP.end).tracks;
    expect(scale).toBeCloseTo(shifted ? DESKTOP_BAR_TURN.firstScale : 1);
    expect(shift).toBeCloseTo(shifted ? DESKTOP_BAR_TURN.secondShift : 0);
  });

  it('마지막 장면이라 08이 끝나는 곳까지 스크롤할 수 있다', () => {
    const untils = getScrollSegments(layout).map(({ until }) => until);

    expect(untils).toContain(DAILY_STEP.arrive);
    expect(untils).toContain(DAILY_STEP.end);
  });
});

it('동작 줄이기에서는 01과 02를 한 화면씩 보인다', () => {
  render(<StillDailyScene layout="mobile" />);

  expect(screen.getAllByRole('img').map((image) => image.getAttribute('alt'))).toEqual(
    DAILY_CARDS.map(({ phoneLabel }) => phoneLabel),
  );
  expect(
    screen.getAllByRole('heading', { level: 3 }).map(({ textContent }) => textContent),
  ).toEqual(DAILY_CARDS.map(({ title }) => title));
  expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(1);
});
