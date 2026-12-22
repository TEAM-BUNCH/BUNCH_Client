import type { StageLayout } from '@/lib/stageLayout';
import { easeInOut, easeInOutSoft, easeOut, getProgress, mix } from '@/lib/progress';
import { STRIP_STEP } from '../02-carousel/cardStrip';
import { getSlotRect, PHONE_PHOTO_CENTER, POP_CARDS } from './popLayout';

/** 장면 시각(step). `scrollPace.ts`와 같은 눈금 */
export const POP_STEP = {
  start: STRIP_STEP.end,
  // 카드가 모두 떠오르고 폰으로 들어가기 전. 동작 줄이기의 정지 화면
  rest: 7.5,
  end: 9.6,
} as const;

/** 카드를 입체로 기울일 때의 원근 거리 */
export const PERSPECTIVE = 900;
const CARD_RADIUS = 30;
// 폰으로 들어가며 작아지는 크기와 눕는 각도
const SINK = { scale: 0.42, rotate: [18, -10, -30] } as const;
const EXIT_DISTANCE: Record<StageLayout, number> = { desktop: 520, mobile: 900 };

export type PopCard = {
  x: number;
  y: number;
  width: number;
  height: number;
  radius: number;
  scale: number;
  rotate: [number, number, number];
  opacity: number;
  /** 폰 화면에 같은 사진이 나타난 정도(0~1). 카드가 사라지는 만큼 나타남 */
  absorbed: number;
  /** 폰 위에 떠 있는 정도(0~1). 그림자의 세기와 거리 */
  lift: number;
};

export type PopFrame = {
  box: { opacity: number; scale: number; y: number };
  phone: { opacity: number; x: number; y: number };
  cards: PopCard[];
  /** 카드 전체가 위로 사라지는 움직임 */
  exit: { opacity: number; y: number };
};

export function getPopFrame(step: number, layout: StageLayout): PopFrame {
  const left = easeInOut(getProgress(step, 8.8, POP_STEP.end));
  const boxLeft = easeInOut(getProgress(step, 8.95, 9.5));
  const flown = getProgress(step, 8.72, 9.3) ** 1.6;
  const distance = EXIT_DISTANCE[layout];

  return {
    box: {
      opacity: easeInOut(getProgress(step, 6.5, 7.2)) * (1 - boxLeft),
      scale: mix(0.25, 1, easeOut(getProgress(step, 6.5, 7.3))),
      y: -boxLeft * distance,
    },
    phone: {
      opacity: easeInOut(getProgress(step, 6.75, 7.1)) * (1 - easeInOut(getProgress(step, 9, 9.3))),
      x: -flown * 170,
      y: (1 - easeOut(getProgress(step, 6.75, 7.55))) * 420 - flown * 1100,
    },
    cards: POP_CARDS.map((_, index) => getPopCard(step, index, layout)),
    exit: { opacity: 1 - left, y: -left * distance },
  };
}

const getSink = (step: number, index: number) =>
  easeInOut(getProgress(step, 7.6 + index * 0.22, 8.02 + index * 0.22));

function getPopCard(step: number, index: number, layout: StageLayout): PopCard {
  const { slot, left, top, width, height, rotate } = POP_CARDS[index] ?? POP_CARDS[0];
  const from = getSlotRect(slot, layout);
  // 캐러셀이 멈춘 직후라 처음부터 움직임이 보이도록 완만한 곡선 사용
  const risen = easeInOutSoft(
    getProgress(step, POP_STEP.start + index * 0.06, POP_STEP.start + 0.8 + index * 0.06),
  );
  const sink = getSink(step, index);
  const absorbed = getProgress(sink, 0.7, 1);
  // 모바일에서는 앞뒤로 기울이지 않고 평면에서만 회전
  const turn = (axis: 0 | 1 | 2) =>
    layout === 'mobile' && axis !== 2 ? 0 : mix(rotate[axis] * risen, SINK.rotate[axis], sink);

  return {
    x: mix(mix(from.x, left + width / 2, risen), PHONE_PHOTO_CENTER.x, sink),
    y: mix(mix(from.y, top + height / 2, risen), PHONE_PHOTO_CENTER.y, sink),
    width: mix(from.width, width, risen),
    height: mix(from.height, height, risen),
    radius: mix(from.radius, CARD_RADIUS, risen),
    scale: mix(1, SINK.scale, sink),
    rotate: [turn(0), turn(1), turn(2)],
    opacity: step > POP_STEP.start ? 1 - absorbed : 0,
    absorbed,
    lift: risen * (1 - sink),
  };
}

const CORNERS = [
  [-1, -1],
  [1, -1],
  [1, 1],
  [-1, 1],
] as const;
// 둥근 모서리 하나를 이루는 점의 각도
const CORNER_ANGLES = [0, 15, 30, 45, 60, 75, 90];
// 카드 가장자리가 실선처럼 남지 않게 넓히는 길이
const OUTLINE_SPREAD = 1;

/** 기울어진 카드의 윤곽이 화면에 놓이는 자리. 맨 뒤 카드 위에만 그림자가 지도록 자르는 선 */
export function getCardOutline({ x, y, width, height, radius, scale, rotate }: PopCard) {
  const [tiltX, tiltY, turn] = rotate.map((angle) => (angle * Math.PI) / 180) as typeof rotate;

  const outline = CORNERS.flatMap(([sideX, sideY], corner) =>
    CORNER_ANGLES.map((angle) => {
      const around = ((180 + corner * 90 + angle) * Math.PI) / 180;
      return [
        (sideX * (width / 2 - radius) + Math.cos(around) * (radius + OUTLINE_SPREAD)) * scale,
        (sideY * (height / 2 - radius) + Math.sin(around) * (radius + OUTLINE_SPREAD)) * scale,
      ] as const;
    }),
  );

  return outline.map(([px, py]) => {
    const turnedX = px * Math.cos(turn) - py * Math.sin(turn);
    const turnedY = px * Math.sin(turn) + py * Math.cos(turn);
    const depth = -turnedX * Math.sin(tiltY);
    const acrossY = turnedY * Math.cos(tiltX) - depth * Math.sin(tiltX);
    const near = PERSPECTIVE / (PERSPECTIVE - turnedY * Math.sin(tiltX) - depth * Math.cos(tiltX));
    return [x + turnedX * Math.cos(tiltY) * near, y + acrossY * near] as const;
  });
}
