import type { StageLayout } from '@/lib/stageLayout';
import { CARD, getSlotX } from '../02-carousel/cardStrip';
import { CAROUSEL_FRAME } from '../02-carousel/carouselLayout';

export const POP_AREA = { width: 1440, height: 883 };

/** 03 시안(1440×883)을 배치마다 놓는 위치와 배율. 모바일은 데스크톱 시안을 54%로 줄인 화면 */
export const POP_FRAME: Record<StageLayout, { left: number; top: number; scale: number }> = {
  desktop: { left: 0, top: 8.5, scale: 1 },
  mobile: { left: -344, top: 244, scale: 0.54 },
};

export const BOX = { left: 720, top: 73, width: 559, height: 736, radius: 160 };

/** 왼쪽 위 모서리를 축으로 34도 기울인 폰 */
export const PHONE = { left: 599, top: 429, width: 637.3, height: 809, angle: -34 };

/**
 * 폰 화면 속 사진. `x`, `y`는 폰 이미지 안에서의 중심.
 * 크기·원근·기울기는 폰 이미지에 원래 있던 사진의 네 모서리에 맞춘 값이고, 원래 사진이 비치지 않게 1px씩 넓힘
 */
export const PHONE_PHOTO = {
  x: 286.7,
  y: 456,
  width: 375.9,
  height: 470.8,
  radius: 25.6,
  perspective: 9833,
  rotate: [35.03, -20.98, 18.32],
} as const;

const ANGLE = (PHONE.angle * Math.PI) / 180;

/** 카드가 빨려 들어가는 자리. 기울어진 폰 화면 속 사진의 중심 */
export const PHONE_PHOTO_CENTER = {
  x: PHONE.left + PHONE_PHOTO.x * Math.cos(ANGLE) - PHONE_PHOTO.y * Math.sin(ANGLE),
  y: PHONE.top + PHONE_PHOTO.x * Math.sin(ANGLE) + PHONE_PHOTO.y * Math.cos(ANGLE),
};

/** 카드 그림자를 자르는 선. 폰의 검은 테두리 안을 지나가 잘린 자리가 보이지 않음 */
export const PHONE_OUTLINE = [
  [1021, 1090],
  [895, 590],
  [834, 348],
  [830, 319],
  [835, 293],
  [849, 271],
  [872, 253],
  [1050, 145],
  [1500, -118],
  [1600, -118],
  [1600, 1090],
] as const;

/** 폰 위에 지는 그림자. 거리·번짐·진하기는 프로토타입의 값 */
export const PHONE_SHADOW = { distance: [24, 32], blur: 9, opacity: 0.3 } as const;
/** 두 번째 카드가 맨 뒤 카드에 드리우는 그림자. 나머지 카드끼리는 겹치지 않음 */
export const CARD_SHADOW = { distance: [11, 15], blur: 6, opacity: 0.5 } as const;

/**
 * 떠 있는 카드의 자리와 기울기. 앞의 카드부터 먼저 폰으로 들어가고 뒤의 카드가 위에 놓임.
 * `slot`은 캐러셀에서 폰과 몇 칸 떨어져 있던 카드인지(왼쪽이 음수)
 */
export const POP_CARDS = [
  {
    slot: 2,
    left: 967.8,
    top: 428.5,
    width: 145.4,
    height: 182.3,
    rotate: [41.04, -41.93, 47.38],
  },
  {
    slot: 1,
    left: 901.9,
    top: 373.9,
    width: 155.6,
    height: 195.1,
    rotate: [23.34, -47.18, 25.66],
  },
  {
    slot: -1,
    left: 764.8,
    top: 328,
    width: 163.8,
    height: 205.4,
    rotate: [21.48, -57.96, 22.93],
  },
  {
    slot: -2,
    left: 623.3,
    top: 306.9,
    width: 182.3,
    height: 215.6,
    rotate: [-4.44, -54.87, -3.95],
  },
] as const;

/** 캐러셀에서 멈춰 있던 카드의 중심과 크기를 03 시안의 좌표로 옮긴 값 */
export function getSlotRect(slot: number, layout: StageLayout) {
  const from = CAROUSEL_FRAME[layout];
  const to = POP_FRAME[layout];
  const ratio = from.scale / to.scale;

  return {
    x: (from.left - to.left) / to.scale + getSlotX(slot) * ratio,
    y: (from.top - to.top) / to.scale + (CARD.top + CARD.height / 2) * ratio,
    width: CARD.width * ratio,
    height: CARD.height * ratio,
    radius: CARD.radius * ratio,
  };
}
