import { render } from '@testing-library/react';
import gsap from 'gsap';
import { afterEach, describe, expect, it } from 'vitest';
import { useFeedPhotoFade } from './useFeedPhotoFade';

function Photos({ activeIndex }: { activeIndex: number }) {
  const photosRef = useFeedPhotoFade(activeIndex);
  return (
    <div ref={photosRef}>
      {[0, 1, 2].map((index) => (
        <span key={index} style={{ opacity: index === 0 ? 1 : 0 }} />
      ))}
    </div>
  );
}

// 테스트는 동기라 틱을 기다리지 않고 페이드 진행을 직접 옮김
const fadesOf = (photo?: HTMLElement) => gsap.getTweensOf(photo ?? [], true);
const fadingTo = (photo?: HTMLElement) => fadesOf(photo).map((fade) => fade.vars.opacity);
const half = (photo?: HTMLElement) =>
  fadesOf(photo).forEach((fade) => {
    fade.progress(0.5);
  });
const finish = (photo?: HTMLElement) =>
  fadesOf(photo).forEach((fade) => {
    fade.progress(1).kill();
  });
const layerOf = (photo?: HTMLElement) => Number(photo?.style.zIndex || 0);

const setup = () => {
  const { container, rerender } = render(<Photos activeIndex={0} />);
  const photos = [...container.querySelectorAll('span')];
  return { photos, show: (index: number) => rerender(<Photos activeIndex={index} />) };
};

describe('피드 카드 사진 교체', () => {
  afterEach(() => {
    gsap.globalTimeline.clear();
  });

  it('새 사진을 맨 위에서 0부터 띄우고, 다 뜨기 전까지 아래 사진은 그대로 둔다', () => {
    const { photos, show } = setup();
    show(1);

    expect(fadingTo(photos[1])).toEqual([1]);
    expect(layerOf(photos[1])).toBeGreaterThan(layerOf(photos[0]));
    expect(photos[0]?.style.opacity).toBe('1');

    finish(photos[1]);
    expect(photos[1]?.style.opacity).toBe('1');
    expect(photos[0]?.style.opacity).toBe('0');
  });

  it('띄우는 중에 또 바뀌면 이전 사진의 페이드는 멈추지 않고, 먼저 끝난 페이드가 새 사진 아래를 숨기지 않는다', () => {
    const { photos, show } = setup();
    show(1);
    show(2);

    expect(fadingTo(photos[1])).toEqual([1]);
    expect(layerOf(photos[2])).toBeGreaterThan(layerOf(photos[1]));
    finish(photos[1]);
    expect(photos[1]?.style.opacity).toBe('1');
    expect(photos[0]?.style.opacity).toBe('1');
  });

  it('다 뜬 뒤 직전 사진으로 돌아가면 그 사진을 다시 맨 위에서 0부터 띄운다', () => {
    const { photos, show } = setup();
    show(1);
    finish(photos[1]);
    show(0);

    expect(fadingTo(photos[0])).toEqual([1]);
    expect(layerOf(photos[0])).toBeGreaterThan(layerOf(photos[1]));
  });

  it('새 사진이 뜨는 중에 아래 깔린 사진으로 돌아가면, 위의 사진을 걷어 내고 아래 사진은 그대로 둔다', () => {
    const { photos, show } = setup();
    show(1);
    half(photos[1]);
    show(0);

    expect(fadingTo(photos[1])).toEqual([0]);
    expect(fadingTo(photos[0])).toEqual([]);
    finish(photos[1]);
    expect(photos[1]?.style.opacity).toBe('0');
    expect(photos[0]?.style.opacity).toBe('1');
  });

  it('아직 0인 새 사진에서 바로 돌아가면 위 사진을 곧바로 숨긴다', () => {
    const { photos, show } = setup();
    show(1);
    show(0);

    expect(fadesOf(photos[1])).toEqual([]);
    expect(photos[1]?.style.opacity).toBe('0');
    expect(photos[0]?.style.opacity).toBe('1');
  });

  it('걷어 내던 맨 위 사진으로 돌아오면 아래 층에서 다시 올리지 않고 그 자리에서 채운다', () => {
    const { photos, show } = setup();
    show(1);
    half(photos[1]);
    const layer = layerOf(photos[1]);
    show(0);
    show(1);

    expect(layerOf(photos[1])).toBe(layer);
    expect(fadingTo(photos[1])).toEqual([1]);
    finish(photos[1]);
    expect(photos[1]?.style.opacity).toBe('1');
  });

  it('다 떴지만 숨겨지지 않은 사진으로 돌아가면 그 위의 사진만 걷어 낸다', () => {
    const { photos, show } = setup();
    show(1);
    show(2);
    finish(photos[1]);
    half(photos[2]);
    show(1);

    expect(fadingTo(photos[2])).toEqual([0]);
    expect(fadingTo(photos[1])).toEqual([]);
    finish(photos[2]);
    expect(photos[2]?.style.opacity).toBe('0');
    expect(photos[1]?.style.opacity).toBe('1');
  });

  it('여러 장을 넘긴 뒤 아직 뜨는 중인 가운데 사진으로 돌아오면 층은 그대로 두고 위 사진만 걷어 낸다', () => {
    const { photos, show } = setup();
    show(1);
    half(photos[1]);
    show(2);
    half(photos[2]);
    const layer = layerOf(photos[1]);
    show(1);

    expect(layerOf(photos[1])).toBe(layer);
    expect(fadingTo(photos[2])).toEqual([0]);
    expect(fadingTo(photos[1])).toEqual([1]);
    finish(photos[2]);
    finish(photos[1]);
    expect(photos[2]?.style.opacity).toBe('0');
    expect(photos[1]?.style.opacity).toBe('1');
  });
});
