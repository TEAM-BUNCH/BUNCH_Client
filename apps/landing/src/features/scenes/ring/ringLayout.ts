import type { StaticImageData } from 'next/image';
import type { StageLayout } from '../lib/stage';
import photo09 from '../assets/photo09.webp';
import photo10 from '../assets/photo10.webp';
import photo11 from '../assets/photo11.webp';
import photo12 from '../assets/photo12.webp';
import photo13 from '../assets/photo13.webp';
import { getProgress } from '../lib/progress';

/** 안쪽 좌표는 링의 정면 중심이 원점인 04 시안(1440×900)의 값. 모바일은 50%로 줄임 */
export const RING_FRAME: Record<StageLayout, { left: number; top: number; scale: number }> = {
  desktop: { left: 720, top: 359, scale: 1 },
  mobile: { left: 187.5, top: 324, scale: 0.5 },
};

/** 사진 한 장이 원통에서 차지하는 각도는 `panelAngle`, 정면에서 보이는 폭은 `panelWidth` */
export const RING = {
  radius: 1350,
  perspective: 1000,
  panelAngle: 32.1,
  panelWidth: 710,
  panelHeight: 500,
  panelRadius: 8,
};

/** 이웃한 사진의 가운데까지 각도. 사진 사이의 빈틈 포함 */
export const PANEL_STEP = 38.4;

/** 링을 그리는 캔버스 높이. 정면 사진의 위아래 가장자리까지 매끄럽게 그릴 여유 포함 */
export const RING_CANVAS_HEIGHT = RING.panelHeight + 12;

const PHOTOS = [photo09, photo10, photo11, photo12, photo13];

/** 시작할 때 정면에 놓이는 사진이 0번이고 왼쪽이 음수. 다 도는 동안 보이는 자리만 채움 */
export const RING_PANELS: { position: number; photo: StaticImageData }[] = [
  { position: -1, photo: photo13 },
  ...PHOTOS.map((photo, position) => ({ position, photo })),
  { position: 5, photo: photo09 },
];

/** 장면 시각(step). `scrollPace.ts`와 같은 눈금 */
export const RING_STEP = {
  // 03이 거의 자리를 잡은 뒤 머무는 구간. 사진을 받고 옅게 미리 그려 나타날 때의 끊김을 줄임
  prepare: 7.1,
  prepared: 7.6,
  appear: 9.1,
  appeared: 9.9,
  // 자리를 다 잡기 전에 돌기 시작해 멈춘 느낌 방지
  turn: 9.75,
  turned: 11.35,
  leave: 11.4,
  end: 12.1,
} as const;

// 장면 시각 1 동안 지나가는 사진 수
const PANELS_PER_STEP = 1.4;
const ANGLE_PER_STEP = PANEL_STEP * PANELS_PER_STEP;
const FULL_TURN = (RING_STEP.turned - RING_STEP.turn) * ANGLE_PER_STEP;

/** 스크롤이 가리키는 회전 각도. 화면은 이 값을 조금 늦게 따라가 관성처럼 멈춤 */
export const getTargetAngle = (step: number) =>
  Math.max(0, Math.min(step, RING_STEP.end) - RING_STEP.turn) * ANGLE_PER_STEP;

/** 반원 게이지가 찬 정도(0~1) */
export const getGauge = (angle: number) => getProgress(angle, 0, FULL_TURN);
