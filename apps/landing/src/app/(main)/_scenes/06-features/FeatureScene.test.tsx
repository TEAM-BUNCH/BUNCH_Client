import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PREPAINT } from '@/constants/prepaint';
import { getScrollSegments } from '@/lib/scrollPace';
import { FEATURE_CARDS, FEATURE_STEP } from './featureLayout';
import { FeatureScene, StillFeatureScene } from './FeatureScene';
import { createFeatureTimeline } from './featureTimeline';

describe.each(['desktop', 'mobile'] as const)('기능 카드의 등장과 퇴장(%s)', (layout) => {
  const setup = () => {
    const { container } = render(<FeatureScene layout={layout} />);
    const scene = container.querySelector<HTMLElement>('[data-feature="scene"]');
    const cards = [...container.querySelectorAll<HTMLElement>('[data-feature="card"]')];
    const timeline = createFeatureTimeline(container, layout).pause();

    return (step: number) => {
      timeline.time(step);
      return {
        pointer: scene?.style.pointerEvents,
        cards: cards.map(({ style, dataset }) => ({
          rise: Number(style.getPropertyValue('--rise')),
          fade: Number(style.getPropertyValue('--fade')),
          play: dataset.play,
        })),
      };
    };
  };

  it('네 장이 모두 나타났다가 사라지고, 되감으면 움직임도 처음으로 돌아간다', () => {
    const getState = setup();

    const shown = getState(FEATURE_STEP.leave);
    expect(shown.cards.map(({ rise, play }) => [rise, play])).toEqual(
      FEATURE_CARDS.map(() => [1, 'on']),
    );
    expect(getState(FEATURE_STEP.end).cards.map(({ fade }) => fade)).toEqual([1, 1, 1, 1]);
    expect(getState(FEATURE_STEP.appear).cards.map(({ rise, play }) => [rise, play])).toEqual(
      FEATURE_CARDS.map(() => [0, 'off']),
    );
  });

  it('카드가 자리 잡고 떠나는 시각에 스크롤 속도가 바뀐다', () => {
    const untils = getScrollSegments(layout).map(({ until }) => until);

    expect(untils).toContain(FEATURE_STEP.settled);
    expect(untils).toContain(FEATURE_STEP.leave);
  });

  it('카드가 보이는 동안에만 마우스에 반응한다', () => {
    const getState = setup();

    expect(getState(FEATURE_STEP.settled).pointer).toBe('auto');
    expect(getState(FEATURE_STEP.end).pointer).toBe('none');
    expect(getState(FEATURE_STEP.appear - 0.1).pointer).toBe('none');
  });

  it('미리 그리는 구간에서만 옅게 있고, 나타나기 전에는 보이지 않는다', () => {
    const getState = setup();

    expect(getState(1.5).cards[0]?.rise).toBe(PREPAINT.opacity);
    expect(getState(8).cards[0]?.rise).toBe(0);
  });
});

it('동작 줄이기에서는 움직임 없이 카드 네 장을 모두 보인다', () => {
  const { container } = render(<StillFeatureScene layout="mobile" />);
  const cards = [...container.querySelectorAll<HTMLElement>('[data-feature="card"]')];

  expect(screen.getAllByRole('heading')).toHaveLength(4);
  expect(
    cards.map(({ style, dataset }) => [style.getPropertyValue('--rise'), dataset.play]),
  ).toEqual(cards.map(() => ['1', 'off']));
});
