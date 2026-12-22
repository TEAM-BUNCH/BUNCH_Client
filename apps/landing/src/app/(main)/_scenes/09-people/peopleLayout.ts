import type { StageLayout } from '@/lib/stageLayout';

/**
 * 09 소중한 사람들의 진행도(r). 프로토타입에서 이 장면이 한 화면 높이만큼 올라오는 동안 0→1로 가고,
 * 타일이 다 차는 1.3까지 이어짐. 장면 시각은 08이 끝나는 24.34에서 시작하고
 * r 1이 PC 스크롤 900px(장면 시각 900/1035)
 */
const START = 24.34;
const STEP_PER_PROGRESS = 900 / 1035;
export const peopleStep = (progress: number) => START + progress * STEP_PER_PROGRESS;

/** 진행도로 적은 프로토타입 구간 */
export const PEOPLE_PHASE = {
  // 08이 사라지는 구간
  dailyFade: [0.15, 0.4],
  // 스크롤이 3배 느려지는 구간(화면설계서 「진입」). 길이는 `scrollPace.ts`에서 정함
  slow: [0.25, 1.45],
  photoShow: [0.34, 0.4],
  // 가운데 점에서 화면 가득 커지는 구간. 커진 정도가 85%를 넘으면 모서리가 0으로 줄어듦
  grow: [0.38, 0.72],
  cornerFrom: 0.85,
  cursor: 0.74,
  typing: [0.76, 0.96],
  // 마크는 0.73부터 0.22 동안 여섯 줄이 차례로, 한 줄은 자기 몫의 70% 동안 나타남
  marks: { from: 0.73, length: 0.22, rowShare: 0.7 },
  tiles: [1, 1.3],
} as const;

export const PEOPLE_TITLE = ['소중한 사람들과', '우리만의 공간을'];

// 픽셀 마크 모양. 5×5 칸 중 칠하는 칸(가로, 세로). 시안 마크 레이어(96:744)의 네 가지
export const MARK_SHAPES: [number, number][][] = [
  '02 11 13 20 22 24 31 33 42',
  '02 11 13 20 24 31 33 42',
  '02 11 12 13 20 21 22 23 24 31 32 33 42',
  '00 04 11 12 13 21 23 31 32 33 40 44',
].map((cells) => cells.split(' ').map(([x = '0', y = '0']) => [Number(x), Number(y)]));

export type MarkColor =
  | 'orange'
  | 'red'
  | 'green'
  | 'cyan'
  | 'purple'
  | 'yellow'
  | 'pink'
  | 'bunch';

/** 픽셀 마크 48개의 시안 자리(x, y, 크기)와 모양 번호, 색 */
export const MARKS: [number, number, number, number, MarkColor][] = [
  [40, 56, 45, 0, 'orange'],
  [209, 60, 36, 1, 'red'],
  [369, 56, 45, 2, 'orange'],
  [538, 60, 36, 0, 'green'],
  [707, 65, 27, 3, 'cyan'],
  [867, 60, 36, 0, 'purple'],
  [1031, 60, 36, 1, 'red'],
  [1200, 65, 27, 2, 'yellow'],
  [1360, 60, 36, 3, 'pink'],
  [40, 201, 45, 2, 'purple'],
  [209, 205, 36, 1, 'green'],
  [378, 210, 27, 0, 'bunch'],
  [538, 205, 36, 1, 'orange'],
  [702, 205, 36, 2, 'bunch'],
  [867, 205, 36, 2, 'cyan'],
  [1031, 205, 36, 2, 'purple'],
  [1200, 210, 27, 0, 'bunch'],
  [1360, 205, 36, 0, 'purple'],
  [49, 355, 27, 0, 'bunch'],
  [209, 351, 36, 2, 'yellow'],
  [373, 351, 36, 3, 'pink'],
  [1027, 346, 45, 1, 'cyan'],
  [1196, 351, 36, 3, 'orange'],
  [1360, 351, 36, 0, 'red'],
  [44, 496, 36, 0, 'pink'],
  [209, 496, 36, 0, 'bunch'],
  [373, 496, 36, 1, 'purple'],
  [1036, 501, 27, 0, 'bunch'],
  [1196, 496, 36, 3, 'red'],
  [1356, 492, 45, 2, 'purple'],
  [49, 646, 27, 1, 'cyan'],
  [213, 646, 27, 0, 'pink'],
  [369, 637, 45, 3, 'red'],
  [533, 637, 45, 2, 'cyan'],
  [707, 646, 27, 0, 'orange'],
  [867, 642, 36, 1, 'bunch'],
  [1031, 642, 36, 1, 'orange'],
  [1191, 637, 45, 1, 'pink'],
  [1356, 637, 45, 2, 'red'],
  [49, 792, 27, 0, 'bunch'],
  [204, 783, 45, 3, 'red'],
  [378, 792, 27, 1, 'pink'],
  [538, 787, 36, 3, 'green'],
  [707, 792, 27, 3, 'yellow'],
  [862, 783, 45, 2, 'green'],
  [1031, 787, 36, 2, 'bunch'],
  [1191, 783, 45, 2, 'yellow'],
  [1356, 783, 45, 2, 'pink'],
];
// 마크 격자 한 칸의 높이. 마크가 몇 번째 줄인지 이 값으로 셈
export const ROW_HEIGHT = 145.45;
export const MARK_ROWS = 6;

/**
 * 마크 격자에 맞춘 검은 타일. 시안은 가로 164.5, 세로 145.45 간격이고 틈이 보이지 않게 1px씩 겹침.
 * 넓은 창(32:9)과 세로로 긴 데스크톱 창까지 덮도록 시안 밖으로 넉넉히 깖
 */
export const TILE = { left: -20, top: -4, gapX: 164.5, gapY: 145.45, size: 165.5 };
const TILE_COLUMNS = { from: -6, until: 15 };
const TILE_ROWS = { from: -2, until: 8 };

// 늘 같은 무작위 순서(타일이 차는 차례)
const shuffle = <T>(items: T[]) => {
  let seed = 0x2f6b;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const other = Math.floor(random() * (index + 1));
    [result[index], result[other]] = [result[other] as T, result[index] as T];
  }
  return result;
};

const tileCells = Array.from({ length: TILE_ROWS.until - TILE_ROWS.from }, (_, row) =>
  Array.from({ length: TILE_COLUMNS.until - TILE_COLUMNS.from }, (_, column) => ({
    x: TILE.left + (column + TILE_COLUMNS.from) * TILE.gapX,
    y: TILE.top + (row + TILE_ROWS.from) * TILE.gapY,
  })),
).flat();
const tileOrder = shuffle(tileCells.map((_, index) => index));

/** 타일 자리와 차는 차례(`order`가 작을수록 먼저) */
export const TILES = tileCells.map((cell, index) => ({ ...cell, order: tileOrder.indexOf(index) }));

export const TITLE_PLACE: Record<StageLayout, string> = {
  desktop: 'top-381.5',
  mobile: 'top-368',
};
