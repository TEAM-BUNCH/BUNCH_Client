import type { StageLayout } from './stage';
import { PEOPLE_PHASE, peopleStep } from '../people/peopleLayout';

/**
 * 스크롤 길이를 정하는 곳. 장면 시각(step)은 프로토타입과 같은 눈금이고,
 * 각 구간을 지나는 데 필요한 스크롤은 `(until - 이전 until) × pace × SCREENS_PER_STEP`개 화면
 */
const PACE: { until: number; pace: number | Record<StageLayout, number> }[] = [
  { until: 1.15, pace: 1.35 }, // 로고가 사라지고 선이 그려지는 구간
  { until: 2, pace: 0.45 }, // 선이 다 그려진 뒤 머무는 구간
  { until: 3, pace: 2.2 }, // 칸이 채워지고 사진이 나타나는 구간
  { until: 3.5, pace: 1 }, // 사진이 커지는 구간
  { until: 6.2, pace: 1 }, // 사진이 폰으로 들어가고 카드가 흐르다 멈추는 구간
  { until: 6.4, pace: 0.6 }, // 멈춘 카드가 떠오르기 시작하는 구간(03)
  { until: 7.2, pace: 1 }, // 카드가 폰 주변에 자리 잡는 구간
  { until: 7.6, pace: 0.5 }, // 카드와 문구가 다 나온 뒤 머무는 구간
  { until: 9.1, pace: 1 }, // 카드가 하나씩 폰 속으로 들어가는 구간
  { until: 12.1, pace: 1 }, // 사진이 붙은 링이 돌아가는 구간(04)
  { until: 15, pace: 0.65 }, // 영상이 재생되며 화면 전체로 커지는 구간(05)
  { until: 15.25, pace: 1 }, // 화면을 채운 영상이 머무는 구간
  { until: 16.2, pace: { desktop: 1, mobile: 2.5 } }, // 기능 카드가 나타나는 구간(06). 모바일은 카드 묶음이 화면보다 길어 더 긺
  { until: 16.5, pace: { desktop: 1, mobile: 1.25 } }, // 카드가 머무는 구간
  { until: 18.07, pace: { desktop: 1, mobile: 1.25 } }, // 카드가 사라지고 폰과 문구가 나타나는 구간(07)
  { until: 21.82, pace: { desktop: 1, mobile: 1.4 } }, // 번들 만들기 네 단계를 넘기는 구간
  { until: 22.5, pace: { desktop: 1, mobile: 1.25 } }, // 폰과 문구가 위로 사라지는 구간
  // 08이 아래에서 올라와 자리 잡는 구간과 멈춰서 01·02를 넘기는 구간. 모바일은 프로토타입 모바일 거리(1032px, 1500px)에 맞춘 배율
  { until: 22.89, pace: { desktop: 1, mobile: 1.34 } },
  { until: 24.34, pace: { desktop: 1, mobile: 1.38 } },
  // 09가 올라오며 08이 사라지기 시작하는 구간과, 스크롤이 3배 느려지는 구간(사진·마크·제목·검은 타일, 화면설계서 「진입」).
  // 모바일은 프로토타입 모바일 거리(진행도 1 = 812px)에 맞춘 배율
  { until: peopleStep(PEOPLE_PHASE.slow[0]), pace: { desktop: 1, mobile: 1.24 } },
  { until: peopleStep(PEOPLE_PHASE.slow[1]), pace: { desktop: 3, mobile: 3.73 } },
];

// 전체 스크롤 길이의 배율. 모든 장면을 만든 뒤 직접 굴려 보며 조정할 값
const SCREENS_PER_STEP: Record<StageLayout, number> = { desktop: 2.3, mobile: 1.85 };

export type ScrollSegment = { from: number; until: number; screens: number };

export function getScrollSegments(layout: StageLayout): ScrollSegment[] {
  return PACE.map(({ until, pace }, index) => {
    const from = PACE[index - 1]?.until ?? 0;
    const layoutPace = typeof pace === 'number' ? pace : pace[layout];
    return { from, until, screens: (until - from) * layoutPace * SCREENS_PER_STEP[layout] };
  });
}

/** 장면 전체를 지나는 데 필요한 스크롤(화면 높이의 배수) */
export const getScrollScreens = (layout: StageLayout) =>
  getScrollSegments(layout).reduce((total, { screens }) => total + screens, 0);
