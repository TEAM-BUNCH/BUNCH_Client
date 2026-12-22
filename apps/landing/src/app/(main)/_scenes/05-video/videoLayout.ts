import type { CSSProperties } from 'react';
import { getProgress } from '@/lib/progress';
import { stagePx, type StageLayout } from '@/lib/stageLayout';
import { VIDEO_SOURCE, type VideoCard } from './videoSource';

/** 05 영상의 장면 시각(프로토타입 값) */
export const VIDEO_STEP = {
  // 03 중간. 첫 프레임이 나올 때까지 받아 둘 시간 확보
  load: 8.5,
  appear: 11.7,
  // 박스가 자리를 다 잡기 전에 재생을 시작해 멈춘 느낌 방지
  play: 12.3,
  appeared: 12.4,
  expand: 12.45,
  end: 15,
  leave: 15.25,
  // 기능 카드(06)가 자리를 잡기 전에 사라지는 시각
  left: { desktop: 16, mobile: 15.63 },
} as const;

/** 장면 시각에 보일 원본 프레임 번호(소수 포함) */
export const getVideoTime = (step: number, layout: StageLayout) =>
  getProgress(step, VIDEO_STEP.play, VIDEO_STEP.end) * (VIDEO_SOURCE[layout].original.frames - 1);

/** 꼭짓점 사이를 천천히 출발해 천천히 멈추는 곡선으로 이은 세로 위치 */
const getFloatY = ({ float }: VideoCard, time: number) => {
  const points = float?.points ?? [];
  const next = points.findIndex(([frame]) => frame > time);
  const [from, to] = [points[next - 1], points[next]];
  if (!from || !to) return 0;

  const progress = (time - from[0]) / (to[0] - from[0]);
  return from[1] + ((to[1] - from[1]) * (1 - Math.cos(Math.PI * progress))) / 2;
};

/** 자리를 잡은 카드가 그 자리에서 위아래로 떠다닌 거리 */
export const getFloatOffset = (card: VideoCard, time: number) =>
  time <= card.rest ? 0 : getFloatY(card, time) - getFloatY(card, card.rest);

// 모바일은 제목이 문단 바로 위. 낮은 창에서 글자가 최소 크기로 커져도 겹치지 않게 문단 세 줄의 실제 높이로 계산
const TITLE_LIFT = `(63 * var(--text-px) + ${stagePx(12)})`;

/** `--grow`가 0에서 1로 커지는 동안 두 길이 사이를 이동 */
const between = (from: string, to: string) =>
  `calc(${from} * (1 - var(--grow)) + ${to} * var(--grow))`;

type Place = { from: number; to: number };
type CopyPlace = { side: Place; bottom: Place };

// 시안 값. 박스는 화면 가운데에서 잰 거리, 글자는 박스 모서리에서 잰 거리
const BOX: Record<StageLayout, { side: number; top: number; bottom: number; radius: number }> = {
  desktop: { side: 600, top: 377, bottom: 325, radius: 100 },
  mobile: { side: 167.5, top: 306, bottom: 294, radius: 40 },
};
const STAGE_WIDTH: Record<StageLayout, number> = { desktop: 1440, mobile: 375 };
const COPY: Record<StageLayout, { title: CopyPlace; text: CopyPlace }> = {
  desktop: {
    title: { side: { from: 84, to: 120 }, bottom: { from: 71, to: 102 } },
    text: { side: { from: 85, to: 131 }, bottom: { from: 90, to: 99 } },
  },
  mobile: {
    title: { side: { from: 20, to: 16 }, bottom: { from: 20, to: 52 } },
    text: { side: { from: 20, to: 16 }, bottom: { from: 20, to: 52 } },
  },
};

/** 처음 박스의 가장자리에서 창 가장자리까지의 거리. 커지면서 0이 됨 */
function getInsets(layout: StageLayout) {
  const { side, top, bottom } = BOX[layout];

  return {
    side: between(`(50vw - ${stagePx(side)})`, '0px'),
    top: between(`(50svh - ${stagePx(top)})`, '0px'),
    bottom: between(`(100lvh - 50svh - ${stagePx(bottom)})`, '0px'),
  };
}

/**
 * 창 전체 크기의 화면을 박스 모양으로 자름.
 * 박스의 폭과 위치를 직접 바꾸면 정수 px 자리에만 그려져 커지는 동안 떨리므로 `clip-path`와 `transform`만 사용
 */
export function getBoxClip(layout: StageLayout) {
  const { side, top, bottom } = getInsets(layout);

  return `inset(${top} ${side} ${bottom} round ${between(stagePx(BOX[layout].radius), '0px')})`;
}

// 크기가 정수나 화면 픽셀로 반올림돼도 가장자리가 비지 않게 두는 여유
const ROUNDING_ROOM = 1.002;

/** 창을 빈틈없이 덮는 영상의 크기. 줄였을 때 빈 곳이 보이지 않게 넘치는 부분도 자르지 않음 */
export function getVideoCover(layout: StageLayout): CSSProperties {
  const { width, height } = VIDEO_SOURCE[layout];

  return {
    width: `calc(${ROUNDING_ROOM} * max(100vw, 100lvh * ${width} / ${height}))`,
    aspectRatio: `${width} / ${height}`,
  };
}

/** 창을 덮은 영상을 박스에 맞게 줄이고 박스의 가운데로 이동. `--start-scale`은 `useStartScale`이 정함 */
export function getVideoMove(layout: StageLayout) {
  const { top, bottom } = BOX[layout];
  const y = between(`(50svh - 50lvh + ${stagePx((bottom - top) / 2)})`, '0px');

  return `translate(-50%, calc(-50% + ${y})) scale(calc(var(--start-scale) * (1 - var(--grow)) + var(--grow)))`;
}

/**
 * 박스 아래쪽을 어둡게 하는 그라데이션(시안 값).
 * 커지는 동안 다시 그리면 첫 방문에서 멈추므로 창을 채운 크기로 한 번만 그려 두고 옮김.
 * `--start-shade`는 `useStartScale`이 정함
 */
export function getShade(layout: StageLayout): CSSProperties {
  const [percent, reach] = layout === 'desktop' ? [42, 0.38] : [55, 0.5];
  // 소수 px로 옮겨도 박스 아래 끝이 밝아지지 않게 아래로 더 칠하는 길이
  const spare = '2px';

  return {
    bottom: `-${spare}`,
    height: `calc(${reach} * 100lvh + ${spare})`,
    background: `linear-gradient(to top, rgb(0 0 0 / ${percent}%) ${spare}, transparent)`,
    transformOrigin: `50% calc(100% - ${spare})`,
    transform: `translateY(calc(-1 * ${getInsets(layout).bottom})) scaleY(calc(var(--start-shade) * (1 - var(--grow)) + var(--grow)))`,
  };
}

/** 처음 박스의 높이가 창 높이의 몇 배인지 */
export const getStartShade = (layout: StageLayout, stageWidth: number, height: number) =>
  ((BOX[layout].top + BOX[layout].bottom) * stageWidth) / STAGE_WIDTH[layout] / height;

/** 처음 박스를 채우는 영상이 창 전체를 채우는 영상의 몇 배인지 */
export function getStartScale(
  layout: StageLayout,
  stageWidth: number,
  width: number,
  height: number,
) {
  const { side, top, bottom } = BOX[layout];
  const unit = stageWidth / STAGE_WIDTH[layout];
  const ratio = VIDEO_SOURCE[layout].width / VIDEO_SOURCE[layout].height;
  const getCoverWidth = (boxWidth: number, boxHeight: number) =>
    Math.max(boxWidth, boxHeight * ratio);

  const startWidth = getCoverWidth(side * 2 * unit, (top + bottom) * unit);

  return (startWidth * ROUNDING_ROOM) / getCoverWidth(width, height);
}

/**
 * 글자가 박스 모서리를 따라가는 이동. 화면을 채운 뒤에는 펼쳐진 주소창에 가리지 않게 그만큼 위로.
 * 위치만 옮기면 브라우저가 글자를 정수 px에 맞춰 떨리므로, 보이지 않을 만큼 돌려 소수 px까지 그리게 함
 */
export function getCopyMove(layout: StageLayout, name: 'title' | 'text') {
  const { side, bottom } = COPY[layout][name];
  const insets = getInsets(layout);
  const isRight = layout === 'desktop' && name === 'text';
  const x = `(${insets.side} + ${between(stagePx(side.from), stagePx(side.to))})`;
  const y = between(stagePx(bottom.from), `(100lvh - 100svh + ${stagePx(bottom.to)})`);
  const lift = layout === 'mobile' && name === 'title' ? ` - ${TITLE_LIFT}` : '';

  return `translate(calc(${isRight ? -1 : 1} * ${x}), calc(-1 * (${insets.bottom} + ${y})${lift})) rotate(0.01deg)`;
}
