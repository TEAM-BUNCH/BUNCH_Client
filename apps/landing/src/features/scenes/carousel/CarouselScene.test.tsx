import { act, render, screen, waitFor } from '@testing-library/react';
import gsap from 'gsap';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { createCardRenderer } from './cardRenderer';
import { STRIP_STEP } from './cardStrip';
import { CarouselScene } from './CarouselScene';
import { useCardStrip } from './useCardStrip';

function TestCarousel({ getStep }: { getStep: () => number }) {
  return <CarouselScene layout="desktop" strip={useCardStrip('desktop', getStep)} />;
}

const renderAt = (initialStep: number) => {
  let step = initialStep;
  const { container } = render(<TestCarousel getStep={() => step} />);
  return {
    moveTo: (next: number) => {
      step = next;
    },
    getPlainCards: () =>
      [...container.querySelectorAll<HTMLElement>('.overflow-hidden')].filter(
        ({ style }) => style.transform !== '',
      ),
  };
};

// 테스트 환경에는 WebGL이 없어 휘지 않는 카드로 대체됨
describe('WebGL을 쓸 수 없는 기기의 캐러셀', () => {
  afterEach(() => vi.restoreAllMocks());

  it('첫 화면이 나타나는 동안에는 사진을 받지 않고, 다 나온 뒤에도 머물러 있으면 받는다', async () => {
    // 실제 시간에 기대지 않도록 ticker에 등록한 함수를 직접 호출
    const addTick = vi.spyOn(gsap.ticker, 'add').mockImplementation((callback) => callback);
    renderAt(0);
    const passTick = (seconds: number) =>
      act(async () => {
        addTick.mock.calls.forEach(([tick]) => tick(seconds, 16, 1, 0));
        await vi.dynamicImportSettled();
      });

    await passTick(3.5);
    expect(document.querySelector('img')).not.toBeInTheDocument();
    await passTick(3.6);
    expect(document.querySelector('img')).toBeInTheDocument();
  });

  it('카드가 나올 차례가 되기 전에는 01 위에 보이지 않고, 차례가 되면 나타난다', async () => {
    const { moveTo, getPlainCards } = renderAt(1.5);
    await waitFor(() => expect(getPlainCards().length).toBeGreaterThan(0), { timeout: 10_000 });

    expect(screen.getByRole('img', { hidden: true, name: /번치 피드 화면/ })).toBeInTheDocument();
    expect(getPlainCards().every(({ style }) => style.opacity === '0')).toBe(true);

    moveTo(STRIP_STEP.end);
    await waitFor(() =>
      expect(getPlainCards().some(({ style }) => style.opacity === '1')).toBe(true),
    );
  });
});

it('그리는 중에 WebGL 연결이 끊기면 휘지 않는 카드를 보이고, 돌아오면 치운다', async () => {
  const create = vi.fn<typeof createCardRenderer>(() => ({ draw: vi.fn(), dispose: vi.fn() }));
  vi.doMock('./cardRenderer', () => ({ createCardRenderer: create }));
  const { getPlainCards } = renderAt(STRIP_STEP.end);
  await waitFor(() => expect(create).toHaveBeenCalled());
  const onLostChange = create.mock.calls[0]?.[2];
  expect(getPlainCards()).toHaveLength(0);

  act(() => onLostChange?.(true));
  await waitFor(() =>
    expect(getPlainCards().some(({ style }) => style.opacity === '1')).toBe(true),
  );

  act(() => onLostChange?.(false));
  expect(getPlainCards()).toHaveLength(0);
  vi.doUnmock('./cardRenderer');
});
