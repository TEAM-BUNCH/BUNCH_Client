import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { POP_STEP } from './popMotion';
import { PopScene, StillPopScene } from './PopScene';
import { createPopTimeline } from './popTimeline';

const getCardPhotos = (container: HTMLElement) =>
  [...container.querySelectorAll('[data-pop="card"] img')].map(
    (image) => image.getAttribute('src')?.match(/photo\d+/)?.[0],
  );

describe('03 팝 카드 장면', () => {
  it('사진을 받을 때가 되기 전에는 문구만 있고 사진은 받지 않는다', () => {
    const { container } = render(<PopScene layout="desktop" activeIndex={0} isNear={false} />);

    expect(screen.getByRole('heading', { name: /함께한 순간이 모이는 곳/ })).toBeInTheDocument();
    expect(container.querySelector('img')).not.toBeInTheDocument();
  });

  it('캐러셀에서 폰 양옆 두 칸에 있던 사진이 카드가 된다', () => {
    const { container } = render(<PopScene layout="desktop" activeIndex={0} isNear />);

    expect(getCardPhotos(container)).toEqual(['photo03', 'photo02', 'photo08', 'photo07']);
  });

  it('정지 화면에는 박스와 폰, 카드가 모두 보인다', () => {
    const { container } = render(<StillPopScene layout="desktop" />);
    const shown = container.querySelectorAll<HTMLElement>(
      '[data-pop="box"], [data-pop="phone"], [data-pop="card"]',
    );

    expect([...shown].map(({ style }) => style.opacity)).toEqual(Array(6).fill('1'));
  });

  it('카드 그림자는 데스크톱에만 있다', () => {
    const countShadows = (layout: 'desktop' | 'mobile') =>
      render(<StillPopScene layout={layout} />).container.querySelectorAll(
        '[data-pop="phone-shadow"], [data-pop="card-shadow"]',
      ).length;

    expect(countShadows('desktop')).toBe(5);
    expect(countShadows('mobile')).toBe(0);
  });

  it('카드가 움직이는 동안에만 보인다', () => {
    const { container } = render(<PopScene layout="desktop" activeIndex={0} isNear />);
    const scene = container.querySelector<HTMLElement>('[data-pop="scene"]');
    const timeline = createPopTimeline(container, 'desktop').pause();

    const visibilities = [
      POP_STEP.rest,
      POP_STEP.start - 0.1,
      POP_STEP.end + 0.1,
      POP_STEP.rest,
    ].map((step) => {
      timeline.time(step);
      return scene?.style.visibility;
    });
    expect(visibilities).toEqual(['inherit', 'hidden', 'hidden', 'inherit']);

    const card = container.querySelector<HTMLElement>('[data-pop="card"]');
    expect(card?.style.opacity).toBe('1');
  });
});
