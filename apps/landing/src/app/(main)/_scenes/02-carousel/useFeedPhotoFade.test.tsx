import { render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useFeedPhotoFade } from './useFeedPhotoFade';

type FakeFade = { onfinish: (() => void) | null; cancel: () => void; isDone: boolean };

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

const mockMethod = (
  name: 'animate' | 'getAnimations',
  method: (this: HTMLElement, ...args: never[]) => unknown,
) => {
  Object.defineProperty(HTMLElement.prototype, name, { value: method, configurable: true });
};

const setup = () => {
  const fades: { element: HTMLElement; fade: FakeFade }[] = [];
  // 테스트 환경에는 Web Animations API가 없어 직접 붙임
  mockMethod('animate', function (this: HTMLElement) {
    const fade: FakeFade = {
      onfinish: null,
      isDone: false,
      cancel: vi.fn(() => {
        fade.isDone = true;
      }),
    };
    fades.push({ element: this, fade });
    return fade;
  });
  mockMethod('getAnimations', function (this: HTMLElement) {
    // 끝났거나 멈춘 페이드는 돌려주지 않음
    return fades
      .filter(({ element, fade }) => element === this && !fade.isDone)
      .map(({ fade }) => fade);
  });
  const { container, rerender } = render(<Photos activeIndex={0} />);
  const photos = [...container.querySelectorAll('span')];
  const finish = (index: number) => {
    const fade = fades[index]?.fade;
    if (!fade) return;
    fade.isDone = true;
    fade.onfinish?.();
  };
  return {
    photos,
    fades,
    finish,
    show: (index: number) => rerender(<Photos activeIndex={index} />),
  };
};

describe('피드 카드 사진 교체', () => {
  afterEach(() => {
    Reflect.deleteProperty(HTMLElement.prototype, 'animate');
    Reflect.deleteProperty(HTMLElement.prototype, 'getAnimations');
  });

  it('새 사진을 맨 위에서 0부터 띄우고, 다 뜨기 전까지 아래 사진은 그대로 둔다', () => {
    const { photos, fades, finish, show } = setup();
    show(1);

    expect(fades.map(({ element }) => element)).toEqual([photos[1]]);
    expect(photos[1]?.style.opacity).toBe('1');
    expect(Number(photos[1]?.style.zIndex)).toBeGreaterThan(Number(photos[0]?.style.zIndex || 0));
    expect(photos[0]?.style.opacity).toBe('1');

    finish(0);
    expect(photos[0]?.style.opacity).toBe('0');
  });

  it('띄우는 중에 또 바뀌면 이전 사진의 페이드는 멈추지 않고, 먼저 끝난 페이드가 새 사진 아래를 숨기지 않는다', () => {
    const { photos, fades, finish, show } = setup();
    show(1);
    show(2);

    expect(fades[0]?.fade.cancel).not.toHaveBeenCalled();
    expect(Number(photos[2]?.style.zIndex)).toBeGreaterThan(Number(photos[1]?.style.zIndex));
    finish(0);
    expect(photos[1]?.style.opacity).toBe('1');
    expect(photos[0]?.style.opacity).toBe('1');
  });

  it('다 뜬 뒤 직전 사진으로 돌아가면 그 사진을 다시 맨 위에서 0부터 띄운다', () => {
    const { photos, fades, finish, show } = setup();
    show(1);
    finish(0);
    show(0);

    expect(fades.map(({ element }) => element)).toEqual([photos[1], photos[0]]);
    expect(Number(photos[0]?.style.zIndex)).toBeGreaterThan(Number(photos[1]?.style.zIndex));
  });

  it('새 사진이 뜨는 중에 아래 깔린 사진으로 돌아가면, 위의 사진을 걷어 내고 아래 사진은 그대로 둔다', () => {
    const { photos, fades, show } = setup();
    show(1);
    show(0);

    expect(fades.map(({ element }) => element)).toEqual([photos[1], photos[1]]);
    expect(photos[1]?.style.opacity).toBe('0');
    expect(photos[0]?.style.opacity).toBe('1');
  });

  it('걷어 내던 맨 위 사진으로 돌아오면 아래 층에서 다시 올리지 않고 그 자리에서 채운다', () => {
    const { photos, fades, show } = setup();
    show(1);
    const layer = photos[1]?.style.zIndex;
    show(0);
    show(1);

    expect(fades.map(({ element }) => element)).toEqual([photos[1], photos[1], photos[1]]);
    expect(photos[1]?.style.zIndex).toBe(layer);
    expect(photos[1]?.style.opacity).toBe('1');
  });

  it('다 떴지만 숨겨지지 않은 사진으로 돌아가면 그 위의 사진만 걷어 낸다', () => {
    const { photos, fades, finish, show } = setup();
    show(1);
    show(2);
    finish(0);
    show(1);

    expect(fades.at(-1)?.element).toBe(photos[2]);
    expect(photos[2]?.style.opacity).toBe('0');
    expect(photos[1]?.style.opacity).toBe('1');
  });

  it('여러 장을 넘긴 뒤 아직 뜨는 중인 가운데 사진으로 돌아오면 층은 그대로 두고 위 사진만 걷어 낸다', () => {
    const { photos, fades, show } = setup();
    show(1);
    show(2);
    const layer = photos[1]?.style.zIndex;
    show(1);

    expect(photos[1]?.style.zIndex).toBe(layer);
    expect(photos[2]?.style.opacity).toBe('0');
    expect(photos[1]?.style.opacity).toBe('1');
    expect(fades.slice(2).map(({ element }) => element)).toEqual([photos[2], photos[1]]);
  });
});
