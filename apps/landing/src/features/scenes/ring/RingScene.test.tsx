import { act, render, screen, waitFor } from '@testing-library/react';
import gsap from 'gsap';
import { describe, expect, it, vi } from 'vitest';
import type { createRingRenderer } from './ringRenderer';
import { PREPAINT } from '../lib/prepaint';
import { getScrollSegments } from '../lib/scrollPace';
import { getGauge, getTargetAngle, PANEL_STEP, RING, RING_PANELS, RING_STEP } from './ringLayout';
import { RingScene, StillRingScene } from './RingScene';
import { createRingTimeline } from './ringTimeline';

describe('링의 회전과 게이지', () => {
  it('링이 사진 두 장 넘게 돌고 게이지가 가득 찬다', () => {
    expect(getTargetAngle(RING_STEP.appear)).toBe(0);
    expect(getGauge(0)).toBe(0);

    const turned = getTargetAngle(RING_STEP.turned);
    expect(turned / PANEL_STEP).toBeCloseTo(2.24);
    expect(getGauge(turned)).toBeCloseTo(1);
  });
});

describe.each(['desktop', 'mobile'] as const)('링의 등장과 퇴장(%s)', (layout) => {
  it('스크롤이 끝나는 시각에 퇴장도 끝나고, 되감으면 다시 보인다', () => {
    const root = document.createElement('div');
    root.innerHTML = '<div data-ring="scene"></div>';
    const scene = root.querySelector<HTMLElement>('[data-ring="scene"]');
    const timeline = createRingTimeline(root, layout).pause();

    expect(timeline.duration()).toBeCloseTo(getScrollSegments(layout).at(-1)?.until ?? 0);
    const opacities = [RING_STEP.end, RING_STEP.turned, RING_STEP.appear].map((step) => {
      timeline.time(step);
      return scene?.style.opacity;
    });
    expect(opacities).toEqual(['0', '1', '0']);
  });

  it('미리 그리는 구간에서만 옅게 있고, 건너뛰어도 나타나기 전에는 보이지 않는다', () => {
    const root = document.createElement('div');
    root.innerHTML = '<div data-ring="scene"></div>';
    const scene = root.querySelector<HTMLElement>('[data-ring="scene"]');
    const timeline = createRingTimeline(root, layout).pause();
    const getOpacity = (step: number) => {
      timeline.time(step);
      return Number(scene?.style.opacity);
    };

    expect(getOpacity(7.3)).toBe(PREPAINT.opacity);
    expect(getOpacity(8)).toBe(0);
    getOpacity(RING_STEP.end);
    expect(getOpacity(8)).toBe(0);
    expect(getOpacity(7.3)).toBe(PREPAINT.opacity);
  });
});

it('링이 다 돌 때까지 보이는 자리에 사진이 빠지지 않는다', () => {
  const { radius, perspective, panelAngle } = RING;
  // 원통의 옆면이 시선과 나란해져 더는 보이지 않는 각도
  const edge = (Math.acos(radius / (radius + perspective)) * 180) / Math.PI;
  const positions = RING_PANELS.map(({ position }) => position * PANEL_STEP);
  const reach = PANEL_STEP - panelAngle / 2;

  expect(Math.min(...positions) - reach).toBeLessThan(-edge);
  expect(Math.max(...positions) + reach).toBeGreaterThan(getTargetAngle(RING_STEP.end) + edge);
});

/** 장면이 한 번 갱신되고, 그때 받기 시작한 파일이 있으면 다 받을 때까지 기다림 */
const passOneTick = () =>
  act(async () => {
    await new Promise<void>((resolve) => {
      gsap.ticker.add(() => resolve(), true);
    });
    await vi.dynamicImportSettled();
  });

describe('04 링 장면', () => {
  it('WebGL을 쓸 수 없으면 휘지 않는 사진으로 링을 만들고 스크롤한 만큼 돌린다', async () => {
    let step = RING_STEP.prepare - 0.1;
    const { container } = render(<RingScene layout="desktop" getStep={() => step} />);
    await passOneTick();
    expect(container.querySelector('img')).not.toBeInTheDocument();

    step = RING_STEP.turned;
    await waitFor(
      () => expect(container.querySelectorAll('img')).toHaveLength(RING_PANELS.length),
      {
        timeout: 10_000,
      },
    );
    await waitFor(() => {
      const ring = container.querySelector<HTMLElement>('.transform-3d');
      expect(parseFloat(ring?.style.getPropertyValue('--ring-angle') ?? '')).toBeLessThan(0);
    });
  });

  it('그리는 중에 WebGL 연결이 끊기면 휘지 않는 사진으로 링을 만들고, 돌아오면 치운다', async () => {
    const create = vi.fn<typeof createRingRenderer>(() => ({ draw: vi.fn(), dispose: vi.fn() }));
    vi.doMock('./ringRenderer', () => ({ createRingRenderer: create }));
    const { container } = render(<RingScene layout="desktop" getStep={() => RING_STEP.turned} />);
    await waitFor(() => expect(create).toHaveBeenCalled());
    const onLostChange = create.mock.calls[0]?.[1];
    expect(container.querySelector('img')).not.toBeInTheDocument();

    act(() => onLostChange?.(true));
    expect(container.querySelectorAll('img')).toHaveLength(RING_PANELS.length);

    act(() => onLostChange?.(false));
    expect(container.querySelector('img')).not.toBeInTheDocument();
    vi.doUnmock('./ringRenderer');
  });

  it('정지 화면은 정면과 양옆 사진, 문구를 보여 준다', () => {
    const { container } = render(<StillRingScene layout="mobile" />);

    expect(container.querySelectorAll('img')).toHaveLength(3);
    expect(
      screen.getByRole('heading', { name: /무엇이든 번들이 될 수 있어요/ }),
    ).toBeInTheDocument();
  });
});
