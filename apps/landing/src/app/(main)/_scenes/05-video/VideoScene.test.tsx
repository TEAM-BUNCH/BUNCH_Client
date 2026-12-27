import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { StageLayout } from '@/lib/stageLayout';
import { PREPAINT } from '@/constants/prepaint';
import { getScrollSegments } from '@/lib/scrollPace';
import { loadVideoFrames } from './videoFrames';
import {
  getFloatOffset,
  getStartScale,
  getStartShade,
  getVideoTime,
  VIDEO_STEP,
} from './videoLayout';
import { StillVideoScene } from './VideoScene';
import { VIDEO_SOURCE } from './videoSource';
import { createVideoTimeline } from './videoTimeline';

describe('카드의 움직임', () => {
  it.each([
    { layout: 'desktop', last: 359 },
    { layout: 'mobile', last: 240 },
  ] as const)(
    '$layout: 재생을 시작할 때 첫 프레임, 끝날 때 마지막 프레임에 있다',
    ({ layout, last }) => {
      expect(getVideoTime(0, layout)).toBe(0);
      expect(getVideoTime(VIDEO_STEP.play, layout)).toBe(0);
      expect(getVideoTime(VIDEO_STEP.end, layout)).toBe(last);
    },
  );

  it.each(VIDEO_SOURCE.desktop.cards)(
    'PC의 $name 카드는 자리를 잡은 뒤 튀지 않고 조금씩 떠다닌다',
    (card) => {
      const times = Array.from({ length: 2000 }, (_, at) => (359 * at) / 1999);
      const offsets = times.map((time) => getFloatOffset(card, time));
      const moves = offsets.slice(1).map((y, at) => Math.abs(y - (offsets[at] ?? 0)));

      expect(getFloatOffset(card, card.rest)).toBe(0);
      expect(Math.max(...moves)).toBeLessThan(0.05);
      expect(Math.max(...offsets) - Math.min(...offsets)).toBeGreaterThan(5);
    },
  );

  it.each(VIDEO_SOURCE.mobile.cards)('모바일의 $name 카드는 자리를 잡은 뒤 멈춰 있다', (card) => {
    expect(getFloatOffset(card, 240)).toBe(0);
  });
});

describe('영상 박스의 등장과 확장', () => {
  const createTimeline = () => {
    const root = document.createElement('div');
    root.innerHTML = '<div data-video="scene"></div>';
    const scene = root.querySelector<HTMLElement>('[data-video="scene"]');
    const timeline = createVideoTimeline(root, 'desktop').pause();
    return (step: number) => {
      timeline.time(step);
      return ['--rise', '--grow'].map((name) => scene?.style.getPropertyValue(name));
    };
  };

  it('스크롤이 끝나는 시각에 화면을 채우고, 되감으면 다시 작아졌다가 사라진다', () => {
    const getState = createTimeline();

    expect(getScrollSegments('desktop').some(({ until }) => until === VIDEO_STEP.end)).toBe(true);
    expect(getState(VIDEO_STEP.end)).toEqual(['1', '1']);
    expect(getState(VIDEO_STEP.appeared)).toEqual(['1', '0']);
    expect(getState(VIDEO_STEP.appear)).toEqual(['0', '0']);
  });

  it.each(['desktop', 'mobile'] as const)(
    '06이 오기 전에 사라지고, 되감으면 다시 보인다(%s)',
    (layout) => {
      const root = document.createElement('div');
      root.innerHTML = '<div data-video="scene"></div>';
      const scene = root.querySelector<HTMLElement>('[data-video="scene"]');
      const timeline = createVideoTimeline(root, layout).pause();
      const getLeave = (step: number) => {
        timeline.time(step);
        return scene?.style.getPropertyValue('--leave');
      };

      expect(getLeave(VIDEO_STEP.left[layout])).toBe('1');
      expect(getLeave(VIDEO_STEP.leave)).toBe('0');
      expect(getLeave(VIDEO_STEP.end)).toBe('0');
    },
  );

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
    const ratio = VIDEO_SOURCE[layout].width / VIDEO_SOURCE[layout].height;
    const coverWidth = Math.max(view[0], view[1] * ratio);
    const width = coverWidth * getStartScale(layout, stage, view[0], view[1]);

    const needed = Math.max(box[0], box[1] * ratio);

    expect(width).toBeGreaterThan(needed);
    expect(width).toBeLessThan(needed * 1.005);
    // 아래쪽 그라데이션은 박스 높이에 맞춤
    expect(getStartShade(layout, stage, view[1]) * view[1]).toBeCloseTo(box[1], 0);
  });
});

describe('프레임 받기', () => {
  const left = VIDEO_SOURCE.desktop.cards[0]!;
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  /** 파일마다 받기를 끝낼 시점을 직접 고르고, 그린 파일 이름을 확인 */
  const setup = (layout: StageLayout = 'desktop') => {
    const requests = new Map<string, (response: unknown) => void>();
    vi.stubGlobal('fetch', (url: string) => new Promise((resolve) => requests.set(url, resolve)));
    const closed: string[] = [];
    vi.stubGlobal('createImageBitmap', (name: string) =>
      Promise.resolve({ name, close: () => closed.push(name) }),
    );
    const drawn: string[] = [];
    const places: number[] = [];
    const canvas = document.createElement('canvas');
    vi.spyOn(canvas, 'getContext').mockReturnValue({
      drawImage: ({ name }: { name: string }, _x: number, y: number) => {
        drawn.push(name);
        places.push(y);
      },
    } as unknown as CanvasRenderingContext2D);
    const frames = loadVideoFrames(canvas, layout);
    const respond = async (name: string, ok = true) => {
      const url = `/video/${layout}/${name}.webp`;
      await vi.waitFor(() => expect(requests.has(url)).toBe(true));
      const resolve = requests.get(url);
      requests.delete(url);
      resolve?.({ ok, blob: () => Promise.resolve(name) });
      // 응답을 풀어 다음 파일을 요청할 때까지 대기
      await new Promise((resolve) => setImmediate(resolve));
    };
    const draw = (time: number) => {
      drawn.length = 0;
      frames.draw(time);
      return [...drawn];
    };
    return { canvas, requests, closed, respond, draw, places, dispose: () => frames.dispose() };
  };

  it('배경과 자리를 잡은 카드, 8장 간격부터 두 카드를 번갈아 세 개씩 받는다', async () => {
    const { requests, respond } = setup();

    expect([...requests.keys()]).toEqual([
      '/video/desktop/background.webp',
      '/video/desktop/left70.webp',
      '/video/desktop/right63.webp',
    ]);
    await respond('background');
    expect([...requests.keys()].at(-1)).toBe('/video/desktop/left62.webp');
  });

  it.each([
    { layout: 'desktop', count: 1 + 70 + 63 },
    { layout: 'mobile', count: 1 + 44 + 37 },
  ] as const)('$layout: 파일 $count개를 한 번씩 받는다', async ({ layout, count }) => {
    const { requests, respond } = setup(layout);
    const names: string[] = [];
    for (let url = [...requests.keys()][0]; url; url = [...requests.keys()][0]) {
      const name = url.replace(`/video/${layout}/`, '').replace('.webp', '');
      names.push(name);
      await respond(name);
    }

    expect(names).toHaveLength(count);
    expect(new Set(names).size).toBe(count);
  });

  it('받지 못한 프레임은 가장 가까운 앞 프레임으로 보이고, 받으면 바뀐다', async () => {
    const { respond, draw } = setup();
    expect(draw(left.rest)).toEqual([]);

    await respond('background');
    expect(draw(left.rest)).toEqual(['background']);
    await respond('left70', false);
    expect(draw(left.rest)).toEqual([]);
    await respond('left62');
    expect(draw(left.rest)).toEqual(['background', 'left62']);
  });

  it('같은 장면은 다시 그리지 않고, 떠다니는 카드는 같은 그림을 옮겨 그리며, 되감으면 카드를 지운다', async () => {
    const { places, respond, draw } = setup();
    await respond('background');
    await respond('left70');

    expect(draw(left.rest)).toEqual(['background', 'left70']);
    expect(places.at(-1)).toBe(left.area.top);
    expect(draw(left.rest)).toEqual([]);
    expect(draw(left.rest + 10.5)).toEqual(['background', 'left70']);
    expect(places.at(-1)).toBe(left.area.top + getFloatOffset(left, left.rest + 10.5));
    expect(places.at(-1)).not.toBe(left.area.top);
    expect(draw(0)).toEqual(['background']);
  });

  it('canvas가 비워졌다가 돌아오면 배경과 카드를 다시 그린다', async () => {
    const { canvas, respond, draw } = setup();
    await respond('background');
    await respond('left70');
    draw(left.rest);

    canvas.dispatchEvent(new Event('contextrestored'));
    expect(draw(left.rest)).toEqual(['background', 'left70']);
  });

  it('배경을 받지 못하면 바로, 카드는 나머지를 받은 뒤 한 번 더 받는다', async () => {
    const { requests, respond, draw } = setup();
    await respond('left70', false);
    await respond('background', false);
    expect(requests.has('/video/desktop/background.webp')).toBe(true);
    await respond('left62');
    await respond('background');
    expect(draw(left.rest)).toEqual(['background', 'left62']);
    expect(requests.has('/video/desktop/left70.webp')).toBe(false);
  });

  it('네트워크가 끊겨 모두 받지 못했으면 잠시 뒤 다시 받고, 돌아오면 배경과 카드가 보인다', async () => {
    const now = vi.spyOn(performance, 'now').mockReturnValue(0);
    const { requests, respond, draw } = setup();
    for (let url = [...requests.keys()][0]; url; url = [...requests.keys()][0]) {
      await respond(url.replace('/video/desktop/', '').replace('.webp', ''), false);
    }

    now.mockReturnValue(4999);
    expect(draw(left.rest)).toEqual([]);
    expect(requests.size).toBe(0);

    now.mockReturnValue(5000);
    draw(left.rest);
    expect(requests.size).toBe(3);
    await respond('background');
    await respond('left70');
    expect(draw(left.rest)).toEqual(['background', 'left70']);
  });

  it('배경만 받지 못했으면 나머지를 기다리지 않고, 세 개씩 받는 중에 먼저 다시 받는다', async () => {
    const now = vi.spyOn(performance, 'now').mockReturnValue(0);
    const { requests, respond, draw } = setup();
    await respond('background', false);
    await respond('background', false);

    now.mockReturnValue(5000);
    draw(left.rest);
    expect(requests.size).toBe(3);
    await respond('left70');
    expect(requests.size).toBe(3);
    await respond('background');
    expect(draw(left.rest)).toEqual(['background', 'left70']);
  });

  it('장면을 치우면 받은 프레임을 해제하고 남은 프레임을 더 받지 않는다', async () => {
    const { requests, closed, respond, dispose } = setup();
    await respond('background');
    dispose();
    expect(closed).toEqual(['background']);

    await respond('left70');
    expect(closed).toEqual(['background', 'left70']);
    expect([...requests.keys()]).toEqual([
      '/video/desktop/right63.webp',
      '/video/desktop/left62.webp',
    ]);
  });
});

it.each([
  { layout: 'desktop', file: /videoStill\./ },
  { layout: 'mobile', file: /videoStillMobile\./ },
] as const)(
  '$layout 정지 화면은 배치에 맞는 마지막 장면과 문구를 보여 준다',
  ({ layout, file }) => {
    render(<StillVideoScene layout={layout} />);

    const image = screen.getByRole('img', { name: /소식 카드가 떠오르는/ });
    expect(image.getAttribute('src')).toMatch(file);
    expect(screen.getByRole('heading', { name: /함께 만드는 기록/ })).toBeInTheDocument();
  },
);
