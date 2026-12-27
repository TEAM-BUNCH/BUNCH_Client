import type { StageLayout } from '@/lib/stageLayout';
import { PEOPLE_PHASE, peopleStep } from '../09-people/peopleLayout';

/** 09의 검은 타일이 다 차는 장면 시각. 여기부터 10이 스크롤 대신 시간으로 재생됨 */
export const CTA_STEP = peopleStep(PEOPLE_PHASE.tiles[1]);

// 스크롤을 올리면 같은 장면을 3배 빠르게 되감음(화면설계서)
export const REWIND_SPEED = 3;

/** 이보다 앞으로 멀리 가면(맨 위로 이동 등) 되감기 없이 바로 처음으로. 09의 타일이 차기 시작하는 시각 */
export const REWIND_FROM = peopleStep(PEOPLE_PHASE.tiles[0]);

export const CTA_SUB = '소중한 사람들과 함께하는 새로운 기록의 시작';
export const CTA_TITLE = ['우리의 첫 번째 번치를', '만들어 볼까요?'];

/** 재생 시각(초). 프로토타입 값. 모바일은 블록 간격과 튕김이 다르고 푸터가 먼저 나옴 */
export const CTA_TIME: Record<
  StageLayout,
  {
    sub: [number, number];
    title: [number, number];
    cursor: number;
    button: [number, number];
    blocks: { from: number; gap: number; length: number; drop: number; bounce: number };
    footer: [number, number];
  }
> = {
  desktop: {
    sub: [0.15, 0.4],
    title: [0.45, 1.1],
    cursor: 0.4,
    button: [1.65, 0.45],
    blocks: { from: 2.1, gap: 0.055, length: 0.75, drop: 260, bounce: 6 },
    footer: [3.7, 0.6],
  },
  mobile: {
    sub: [0.15, 0.4],
    title: [0.45, 0.5],
    cursor: 0.4,
    button: [1.65, 0.45],
    blocks: { from: 2.1, gap: 0.07, length: 0.75, drop: 200, bounce: 4 },
    footer: [3.4, 0.6],
  },
};

/** `slot`은 떨어지는 차례(간격 `gap`의 배수) */
type Block = { x: number; y: number; width: number; corner: string; slot: number };

/**
 * 시안 밖으로 이어 놓는 맨 아래 줄. 넓은 창에서도 바닥이 화면 끝까지 차도록 양쪽에 `count`개씩.
 * 시안 끝 블록(`edge`) 바로 뒤에 반 칸씩 이어 떨어져 전체 길이는 그대로
 */
function extendRow(
  { y, width, corner, step, count }: Omit<Block, 'x' | 'slot'> & { step: number; count: number },
  edges: { x: number; slot: number; direction: -1 | 1 }[],
): Block[] {
  return edges.flatMap(({ x, slot, direction }) =>
    Array.from({ length: count }, (_, index) => ({
      x: x + direction * step * (index + 1),
      y,
      width,
      corner,
      slot: slot + (index + 1) / 2,
    })),
  );
}

// 시안 10의 블록. 배열 순서가 떨어지는 차례. 시안에서 화면 끝에 걸린 블록도 바깥이 이어지므로 모서리를 모두 둥글림
// PC 시안 프레임(883)은 무대(900) 가운데에 놓여 y에 8.5를 더함
const DESKTOP_FIGMA = [
  { x: 272, y: 745, width: 146, corner: 'rounded-t-r7' },
  { x: 431, y: 745, width: 147, corner: 'rounded-t-r7' },
  { x: 112, y: 745, width: 146, corner: 'rounded-t-r7' },
  { x: -48, y: 745, width: 146, corner: 'rounded-t-r7' },
  { x: 1231, y: 745, width: 147, corner: 'rounded-t-r7' },
  { x: 1071, y: 745, width: 147, corner: 'rounded-t-r7' },
  { x: 911, y: 745, width: 147, corner: 'rounded-t-r7' },
  { x: 751, y: 745, width: 147, corner: 'rounded-t-r7' },
  { x: 591, y: 745, width: 147, corner: 'rounded-t-r7' },
  { x: 1391, y: 745, width: 147, corner: 'rounded-t-r7' },
  { x: 911, y: 585, width: 147, corner: 'rounded-r7' },
  { x: 1071, y: 585, width: 147, corner: 'rounded-r7' },
  { x: 1231, y: 585, width: 147, corner: 'rounded-r7' },
  { x: 112, y: 585, width: 146, corner: 'rounded-r7' },
  { x: -48, y: 585, width: 146, corner: 'rounded-r7' },
  { x: 1391, y: 585, width: 147, corner: 'rounded-r7' },
  { x: 1391, y: 425, width: 147, corner: 'rounded-r7' },
  { x: -48, y: 425, width: 146, corner: 'rounded-r7' },
  { x: 1231, y: 425, width: 147, corner: 'rounded-r7' },
  { x: 1391, y: 265, width: 147, corner: 'rounded-r7' },
].map((block, slot) => ({ ...block, y: block.y + 8.5, slot }));

// 1920 시안(697:4342)에서 무대 밖에 더 쌓은 기둥. 같은 줄의 1391 기둥 블록과 같은 순간에 떨어짐
const DESKTOP_SIDE_SLOT: Record<number, number> = { 745: 9, 585: 15, 425: 16, 265: 19, 105: 19 };
const DESKTOP_SIDE = [
  [-208, 745],
  [-368, 745],
  [1551, 745],
  [1711, 745],
  [-208, 585],
  [-368, 585],
  [1551, 585],
  [1711, 585],
  [-208, 425],
  [-368, 425],
  [1711, 425],
  [-208, 265],
  [1711, 265],
  [1711, 105],
].map(([x = 0, y = 0]) => ({
  x,
  y: y + 8.5,
  width: 147,
  corner: y === 745 ? 'rounded-t-r7' : 'rounded-r7',
  slot: DESKTOP_SIDE_SLOT[y] ?? 0,
}));

const DESKTOP_BLOCKS: Block[] = [
  ...DESKTOP_FIGMA,
  ...DESKTOP_SIDE,
  ...extendRow({ y: 753.5, width: 147, corner: 'rounded-t-r7', step: 160, count: 4 }, [
    { x: -368, slot: 9, direction: -1 },
    { x: 1711, slot: 9, direction: 1 },
  ]),
];

const MOBILE_FIGMA: Block[] = [
  [112, 746],
  [191, 746],
  [33, 746],
  [-46, 746],
  [349, 746],
  [270, 746],
  [270, 667],
  [349, 667],
  [33, 667],
  [-46, 667],
  [349, 588],
  [-46, 588],
  [349, 509],
].map(([x = 0, y = 0], slot) => ({ x, y, width: 72, corner: 'rounded-r4', slot }));

const MOBILE_BLOCKS: Block[] = [
  ...MOBILE_FIGMA,
  ...extendRow({ y: 746, width: 72, corner: 'rounded-r4', step: 79, count: 3 }, [
    { x: -46, slot: 3, direction: -1 },
    { x: 349, slot: 4, direction: 1 },
  ]),
  ...[
    [-125, 667, 9.5],
    [-125, 588, 11.5],
    [-125, 509, 12],
    [428, 667, 7.5],
    [428, 588, 10.5],
  ].map(([x = 0, y = 0, slot = 0]) => ({ x, y, width: 72, corner: 'rounded-r4', slot })),
];

export const BLOCKS: Record<StageLayout, Block[]> = {
  desktop: DESKTOP_BLOCKS,
  mobile: MOBILE_BLOCKS,
};
export const BLOCK_SIZE: Record<StageLayout, number> = { desktop: 147, mobile: 72 };
