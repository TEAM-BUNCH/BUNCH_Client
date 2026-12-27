import { describe, expect, it } from 'vitest';
import { STRIP_STEP } from './cardStrip';
import { createCarouselTimeline } from './carouselTimeline';

const LAYOUTS = ['desktop', 'mobile'] as const;

const renderLayers = () => {
  const root = document.createElement('div');
  root.innerHTML =
    '<div data-intro="grid"></div><div data-intro="photo" style="opacity: 1"></div><div data-carousel="phone"></div>';
  const find = (selector: string) => root.querySelector<HTMLElement>(selector)?.style;
  return {
    root,
    grid: find('[data-intro="grid"]'),
    photo: find('[data-intro="photo"]'),
    phone: find('[data-carousel="phone"]'),
  };
};

describe.each(LAYOUTS)('캐러셀로 넘어가는 타임라인(%s)', (layout) => {
  it('01 장면이 끝날 때까지 폰은 보이지 않는다', () => {
    const { root, phone } = renderLayers();
    createCarouselTimeline(root, layout).pause().time(3.5);

    expect(phone?.visibility).toBe('hidden');
  });

  it('화면이 멈춘 구간에서 폰을 옅게 미리 그리고, 칸이 채워지기 전에 숨긴다', () => {
    const { root, phone } = renderLayers();
    const timeline = createCarouselTimeline(root, layout).pause();

    timeline.time(1.5);
    expect(phone?.visibility).toBe('inherit');
    expect(Number(phone?.opacity)).toBeLessThan(0.005);

    timeline.time(2);
    expect(phone?.visibility).toBe('hidden');

    timeline.time(4.4).time(1);
    expect(phone?.visibility).toBe('hidden');
  });

  it('피드 카드의 사진 칸은 검게 두었다가, 01 사진이 거의 닿을 때 사진이 사라지는 만큼 채우고 글자는 도착한 뒤에 띄운다', () => {
    const { root, photo, phone } = renderLayers();
    const timeline = createCarouselTimeline(root, layout).pause();
    const read = (name: string) => Number(phone?.getPropertyValue(name));
    const state = () => [read('--feed-photo'), read('--feed-text')];

    // 옅게 미리 그리는 구간에서는 다 켜 둠
    timeline.time(1.5);
    expect(state()).toEqual([1, 1]);
    timeline.time(4);
    expect(state()).toEqual([0, 0]);
    // 닿기 시작 전에는 01 사진이 그대로
    timeline.time(4.1);
    expect(read('--feed-photo')).toBe(0);
    expect(Number(photo?.opacity)).toBe(1);
    // 닿기 직전에는 01 사진이 옅어지는 만큼 피드 사진이 채워짐
    timeline.time(4.265);
    expect(read('--feed-photo')).toBeCloseTo(0.5, 1);
    expect(Number(photo?.opacity)).toBeCloseTo(0.5, 1);
    timeline.time(4.6);
    expect(state()).toEqual([1, 1]);
    expect(photo?.visibility).toBe('hidden');
    // 되감으면 다시 비움
    timeline.time(4);
    expect(state()).toEqual([0, 0]);
  });

  it('카드가 멈추면 폰만 남고, 03으로 넘어가면 폰도 사라진다', () => {
    const { root, grid, photo, phone } = renderLayers();
    const timeline = createCarouselTimeline(root, layout).pause();
    timeline.time(STRIP_STEP.end);

    expect(phone?.visibility).toBe('inherit');
    expect(grid?.visibility).toBe('hidden');
    expect(photo?.visibility).toBe('hidden');

    timeline.time(timeline.duration());
    expect(phone?.visibility).toBe('hidden');
  });
});
