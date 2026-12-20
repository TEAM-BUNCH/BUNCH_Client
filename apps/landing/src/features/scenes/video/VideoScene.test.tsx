import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PREPAINT } from '../lib/prepaint';
import { getScrollSegments } from '../lib/scrollPace';
import { loadVideoFrames } from './videoFrames';
import { CARD_FRAME_COUNT, getFrameIndex, getStartScale, VIDEO, VIDEO_STEP } from './videoLayout';
import { StillVideoScene } from './VideoScene';
import { createVideoTimeline } from './videoTimeline';

describe('스크롤로 넘기는 프레임', () => {
  it('재생하는 동안 한 장도 건너뛰지 않고 마지막 프레임까지 간다', () => {
    const { play, end } = VIDEO_STEP;
    const indexes = Array.from({ length: 2000 }, (_, at) =>
      getFrameIndex(play + ((end - play) * at) / 1999),
    );

    expect([...new Set(indexes)]).toEqual(
      Array.from({ length: CARD_FRAME_COUNT + 1 }, (_, index) => index),
    );
    expect(getFrameIndex(0)).toBe(0);
  });
});

describe('영상 박스의 등장과 확장', () => {
  const createTimeline = () => {
    const root = document.createElement('div');
    root.innerHTML = '<div data-video="scene"></div>';
    const scene = root.querySelector<HTMLElement>('[data-video="scene"]');
    const timeline = createVideoTimeline(root).pause();
    return (step: number) => {
      timeline.time(step);
      return ['--rise', '--grow'].map((name) => scene?.style.getPropertyValue(name));
    };
  };

  it('스크롤이 끝나는 시각에 화면을 채우고, 되감으면 다시 작아졌다가 사라진다', () => {
    const getState = createTimeline();

    expect(getScrollSegments('desktop').at(-1)?.until).toBe(VIDEO_STEP.end);
    expect(getState(VIDEO_STEP.end)).toEqual(['1', '1']);
    expect(getState(VIDEO_STEP.appeared)).toEqual(['1', '0']);
    expect(getState(VIDEO_STEP.appear)).toEqual(['0', '0']);
  });

  it('처음 내려갈 때 미리 그리는 구간에서만 옅게 있고, 나타나기 전에는 보이지 않는다', () => {
    const getState = createTimeline();

    expect(getState(1)).toEqual(['0', '0']);
    expect(getState(1.5)).toEqual([String(PREPAINT.opacity), '0']);
    expect(getState(2)).toEqual(['0', '0']);
  });
});

describe('커지기 전 영상의 크기', () => {
  it.each([
    { name: 'PC', layout: 'desktop', stage: 1440, box: [1200, 702], view: [1440, 900] },
    { name: '넓은 PC', layout: 'desktop', stage: 1280, box: [1066.7, 624], view: [1920, 800] },
    { name: '모바일', layout: 'mobile', stage: 375, box: [335, 600], view: [375, 812] },
    { name: '가로 휴대폰', layout: 'mobile', stage: 208.9, box: [186.6, 334.3], view: [844, 390] },
  ] as const)('$name: 처음 박스를 빈틈없이, 넘치지 않게 덮는다', ({ layout, stage, box, view }) => {
    const ratio = VIDEO.width / VIDEO.height;
    const coverWidth = Math.max(view[0], view[1] * ratio);
    const width = coverWidth * getStartScale(layout, stage, view[0], view[1]);

    const needed = Math.max(box[0], box[1] * ratio);

    expect(width).toBeGreaterThan(needed);
    expect(width).toBeLessThan(needed * 1.005);
  });
});

describe('프레임 받기', () => {
  afterEach(() => vi.unstubAllGlobals());

  /** 파일마다 받기를 끝낼 시점을 직접 고르고, 그린 파일 이름을 확인 */
  const setup = () => {
    const requests = new Map<string, (response: unknown) => void>();
    vi.stubGlobal('fetch', (url: string) => new Promise((resolve) => requests.set(url, resolve)));
    const closed: string[] = [];
    vi.stubGlobal('createImageBitmap', (name: string) =>
      Promise.resolve({ name, close: () => closed.push(name) }),
    );
    const drawn: string[] = [];
    const canvas = document.createElement('canvas');
    vi.spyOn(canvas, 'getContext').mockReturnValue({
      drawImage: ({ name }: { name: string }) => drawn.push(name),
    } as unknown as CanvasRenderingContext2D);
    const frames = loadVideoFrames(canvas);
    const respond = async (name: string, ok = true) => {
      const url = `/video/${name}.webp`;
      await vi.waitFor(() => expect(requests.has(url)).toBe(true));
      const resolve = requests.get(url);
      requests.delete(url);
      resolve?.({ ok, blob: () => Promise.resolve(name) });
      // 응답을 풀어 다음 파일을 요청할 때까지 대기
      await new Promise((resolve) => setImmediate(resolve));
    };
    const draw = (index: number) => {
      drawn.length = 0;
      frames.draw(index);
      return [...drawn];
    };
    return { canvas, requests, closed, respond, draw, dispose: () => frames.dispose() };
  };

  it('배경과 8장 간격부터 세 개씩 받는다', async () => {
    const { requests, respond } = setup();

    expect([...requests.keys()]).toEqual([
      '/video/background.webp',
      '/video/cards08.webp',
      '/video/cards16.webp',
    ]);
    await respond('background');
    expect([...requests.keys()].at(-1)).toBe('/video/cards24.webp');
  });

  it('받지 못한 프레임은 가장 가까운 앞 프레임으로 보이고, 받으면 바뀐다', async () => {
    const { respond, draw } = setup();
    expect(draw(18)).toEqual([]);

    await respond('background');
    expect(draw(18)).toEqual(['background']);
    await respond('cards16', false);
    expect(draw(18)).toEqual([]);
    await respond('cards08');
    expect(draw(18)).toEqual(['cards08']);
  });

  it('같은 프레임은 다시 그리지 않고, 처음으로 되감으면 카드를 지운다', async () => {
    const { respond, draw } = setup();
    await respond('background');
    await respond('cards08');

    expect(draw(8)).toEqual(['background', 'cards08']);
    expect(draw(8)).toEqual([]);
    expect(draw(0)).toEqual(['background']);
  });

  it('canvas가 비워졌다가 돌아오면 배경과 카드를 다시 그린다', async () => {
    const { canvas, respond, draw } = setup();
    await respond('background');
    await respond('cards08');
    draw(8);

    canvas.dispatchEvent(new Event('contextrestored'));
    expect(draw(8)).toEqual(['background', 'cards08']);
  });

  it('배경을 받지 못하면 바로, 카드는 나머지를 받은 뒤 한 번 더 받는다', async () => {
    const { requests, respond, draw } = setup();
    await respond('cards08', false);
    await respond('background', false);
    expect(requests.has('/video/background.webp')).toBe(true);
    await respond('cards16');
    await respond('background');
    expect(draw(16)).toEqual(['background', 'cards16']);
    expect(requests.has('/video/cards08.webp')).toBe(false);
  });

  it('장면을 치우면 받은 프레임을 해제하고 남은 프레임을 더 받지 않는다', async () => {
    const { requests, closed, respond, dispose } = setup();
    await respond('background');
    dispose();
    expect(closed).toEqual(['background']);

    await respond('cards08');
    expect(closed).toEqual(['background', 'cards08']);
    expect([...requests.keys()]).toEqual(['/video/cards16.webp', '/video/cards24.webp']);
  });
});

it('정지 화면은 영상의 마지막 장면과 문구를 보여 준다', () => {
  render(<StillVideoScene layout="mobile" />);

  expect(screen.getByRole('img', { name: /소식 카드가 떠오르는/ })).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: /함께 만드는 기록/ })).toBeInTheDocument();
});
