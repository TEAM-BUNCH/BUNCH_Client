import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { getScrollSegments } from '../lib/scrollPace';
import { BundleScene, StillBundleScene } from './BundleScene';
import { BUNDLE_STEP, BUNDLE_STEPS } from './bundleSteps';
import { createBundleTimeline } from './bundleTimeline';

describe.each(['desktop', 'mobile'] as const)('번들 만들기 단계(%s)', (layout) => {
  const setup = () => {
    const { container } = render(<BundleScene layout={layout} />);
    const find = (name: string) =>
      [...container.querySelectorAll<HTMLElement>(`[data-bundle="${name}"]`)].map(
        ({ style }) => style,
      );
    const timeline = createBundleTimeline(container, layout).pause();

    return (step: number) => {
      timeline.time(step);
      return {
        scene: Number(find('scene')[0]?.opacity),
        items: find('item').map(({ opacity }) => Number(opacity)),
        shades: find('shade').map(({ opacity }) => Number(opacity)),
        list: find('list')[0]?.transform,
        marks: [...container.querySelectorAll('[data-bundle="mark"]')].map(
          (mark) => mark.getAttribute('data-on') === 'true',
        ),
      };
    };
  };
  const getRest = (index: number) => BUNDLE_STEP.settled + BUNDLE_STEP.turn * index;

  it('단계마다 문구 하나만 또렷하고, 지나간 폰은 어두워진다', () => {
    const getState = setup();

    BUNDLE_STEPS.forEach((_, current) => {
      const { scene, items, shades } = getState(getRest(current));
      expect(scene).toBe(1);
      expect(items).toEqual(BUNDLE_STEPS.map((__, index) => (index === current ? 1 : 0.25)));
      expect(shades).toEqual(BUNDLE_STEPS.map((__, index) => (index < current ? 0.35 : 0)));
    });
  });

  it('지나온 단계의 원은 채워지고, 되감으면 다시 비워진다', () => {
    const getState = setup();

    BUNDLE_STEPS.forEach((_, current) => {
      expect(getState(getRest(current)).marks).toEqual(
        BUNDLE_STEPS.map((__, index) => index <= current),
      );
    });
    expect(getState(getRest(0.5)).marks).toEqual([true, false, false, false]);
    expect(getState(getRest(0)).marks).toEqual([true, false, false, false]);
  });

  it('건너뛰었다가 되감아도 첫 단계로 돌아오고, 나타나기 전과 끝난 뒤에는 보이지 않는다', () => {
    const getState = setup();
    const first = getState(getRest(0));

    expect(getState(BUNDLE_STEP.end).scene).toBe(0);
    expect(getState(getRest(0))).toEqual(first);
    expect(getState(BUNDLE_STEP.line - 0.1).scene).toBe(0);
  });

  it('마지막 단계에서 잠시 멈춘 뒤 사라지고, 사라지는 구간까지 스크롤할 수 있다', () => {
    expect(getRest(3)).toBeCloseTo(BUNDLE_STEP.leave);
    expect(getScrollSegments(layout).map(({ until }) => until)).toContain(BUNDLE_STEP.end);
  });
});

it('동작 줄이기에서는 단계마다 폰과 문구를 한 화면씩 보인다', () => {
  const { container } = render(<StillBundleScene layout="mobile" />);
  const marks = [...container.querySelectorAll('[data-bundle="mark"]')].map(
    (mark) => mark.getAttribute('data-on') === 'true',
  );

  expect(marks).toEqual(
    BUNDLE_STEPS.flatMap((_, current) => BUNDLE_STEPS.map((__, index) => index <= current)),
  );
  expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(1);

  expect(screen.getAllByRole('img').map((image) => image.getAttribute('alt'))).toEqual(
    BUNDLE_STEPS.map(({ phoneLabel }) => phoneLabel),
  );
});
