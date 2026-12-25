import type { CSSProperties } from 'react';
import { stagePx, type StageLayout } from '@/lib/stageLayout';

/** 06 기능 카드의 장면 시각. 길이의 비율은 프로토타입 값 */
export const FEATURE_STEP = {
  appear: 15.25,
  settled: 16.2,
  leave: 16.5,
  end: 17.4,
} as const;

export type FeatureName = 'bunches' | 'invite' | 'visibility' | 'profile';

type Place = { left: number; top: number; width: number; height: number };
type FeatureCard = {
  name: FeatureName;
  color: string;
  title: string[];
  /** 배치마다 줄바꿈이 다르면 배치별로 나눔 */
  text: string[] | Record<StageLayout, string[]>;
  place: Record<StageLayout, Place>;
};

// 데스크톱 시안(883)을 장면 화면(900)의 세로 가운데에 놓는 차이
const DESKTOP_TOP = 8.5;

export const FEATURE_CARDS: FeatureCard[] = [
  {
    name: 'bunches',
    color: 'bg-primitive-pink-300',
    title: ['모임마다', '우리만의 번치'],
    text: ['친구, 연인, 동아리까지.', '하나의 계정으로', '여러 번치를 운영할 수 있어요.'],
    place: {
      desktop: { left: 120, top: 54 + DESKTOP_TOP, width: 677, height: 368 },
      mobile: { left: 16, top: 78, width: 343, height: 322 },
    },
  },
  {
    name: 'invite',
    color: 'bg-primitive-bunch-400',
    title: ['초대 링크 하나로', '간편하게 시작해요'],
    text: {
      desktop: ['번치를 만들고 초대 링크를 공유해', '함께하고 싶은 사람들을 초대해 보세요.'],
      mobile: ['번치를 만들고 초대 링크를 공유해', '함께하고 싶은 사람들을', '초대해 보세요.'],
    },
    place: {
      desktop: { left: 813, top: 54 + DESKTOP_TOP, width: 507, height: 368 },
      mobile: { left: 16, top: 416, width: 343, height: 243.16 },
    },
  },
  {
    name: 'visibility',
    color: 'bg-primitive-green-400',
    title: ['모두에게 공개하거나,', '우리끼리만 간직하거나'],
    text: ['공개부터 비공개까지.', '우리의 기록을 누구와 나눌지 직접 정할 수 있어요.'],
    place: {
      desktop: { left: 120, top: 438 + DESKTOP_TOP, width: 476, height: 371 },
      mobile: { left: 16, top: 675.16, width: 343, height: 220 },
    },
  },
  {
    name: 'profile',
    color: 'bg-primitive-orange-400',
    title: ['함께한 시간이', '하나의 프로필로'],
    text: [
      '함께 만든 번들은 번치 프로필에 차곡차곡.',
      '언제든 우리의 지난 추억을 돌아볼 수 있어요.',
    ],
    place: {
      desktop: { left: 612, top: 438 + DESKTOP_TOP, width: 710, height: 371 },
      mobile: { left: 16, top: 911.16, width: 343, height: 240.64 },
    },
  },
];

/** 모바일 시안 화면(812)의 가운데에서 마지막 카드 아래 여백까지의 거리 */
const MOBILE_REACH = 911.16 + 240.64 + 34 - 406;

/** 동작 줄이기에서 카드 네 장을 모두 담는 높이 */
export const FEATURE_STILL_HEIGHT: Record<StageLayout, string> = {
  desktop: '100svh',
  mobile: `calc(50svh + ${stagePx(MOBILE_REACH)})`,
};

/** 모바일에서 화면보다 긴 카드 묶음을 끝까지 올리는 이동. `--stack`은 타임라인이 정함 */
export const getStackMove = (layout: StageLayout) =>
  layout === 'mobile'
    ? `translateY(calc(-1 * var(--stack) * max(0px, ${stagePx(MOBILE_REACH)} - 50svh)))`
    : undefined;

/** 카드의 자리와 등장(`--rise`)·퇴장(`--exit`, `--fade`). 세 값은 타임라인이 정함 */
export function getCardStyle(layout: StageLayout, place: Place): CSSProperties {
  const distance = layout === 'desktop' ? 120 : 24;
  // 모바일은 화면설계서에 따라 크기를 바꾸지 않음
  const scale = layout === 'desktop' ? ' scale(calc(0.94 + 0.06 * var(--rise)))' : '';

  return {
    left: stagePx(place.left),
    top: stagePx(place.top),
    width: stagePx(place.width),
    height: stagePx(place.height),
    opacity: 'calc(var(--rise) * (1 - var(--fade)))',
    transform: `translateY(calc((1 - var(--rise)) * ${stagePx(distance)} - var(--exit) * 70svh))${scale}`,
  };
}
