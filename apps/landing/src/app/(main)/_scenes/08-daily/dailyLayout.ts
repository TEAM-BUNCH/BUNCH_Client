import type { StaticImageData } from 'next/image';
import type { StageLayout } from '@/lib/stageLayout';
import feedPhone from '@/assets/dailyFeed.webp';
import feedPhoneMobile from '@/assets/dailyFeedMobile.webp';
import kokPhone from '@/assets/dailyKok.webp';
import kokPhoneMobile from '@/assets/dailyKokMobile.webp';

/**
 * 08 일상의 장면 시각. 07이 위로 사라지기 시작할 때(`enter`) 아래에서 올라와
 * `arrive`에 자리를 잡고, `end`까지 멈춘 채 진행 바가 차며 01에서 02로 넘어감.
 * 간격은 프로토타입 PC 거리(올라오기 1103px, 멈춤 1500px)를 장면 시각으로 바꾼 값
 */
export const DAILY_STEP = {
  enter: 21.82,
  // 01의 설명과 폰이 나타나기 시작하는 시각(자리 잡기 500px 전)
  reveal: 22.4,
  arrive: 22.89,
  end: 24.34,
} as const;

/** 멈춘 구간(`arrive`~`end`) 안에서 일이 일어나는 비율. 프로토타입 값 */
export const DAILY_PHASE = {
  // 첫 번째 진행 바가 다 차는 지점
  firstBar: 0.42,
  // 01에서 02로 넘어가는 구간
  turn: { from: 0.42, length: 0.3 },
  // 두 번째 진행 바가 차는 구간
  secondBar: { from: 0.5, length: 0.45 },
} as const;

/**
 * PC 진행 바는 지금 단계의 폰 오른쪽 끝에 맞춰 끝남(시안 08-1, 08-2). 01에서는 첫 바가 131~648,
 * 02로 넘어가면 첫 바가 12px 줄고 두 번째 바가 12px 왼쪽으로 와서 02 폰 끝(1235)에 맞음
 */
export const DESKTOP_BAR_TURN = {
  firstScale: 505 / 517,
  secondShift: (-12 / 593) * 100,
} as const;

type DailyCard = {
  number: string;
  title: string;
  text: string;
  phone: Record<StageLayout, StaticImageData>;
  phoneLabel: string;
};

export const DAILY_CARDS: DailyCard[] = [
  {
    number: '01',
    title: '다양한 일상을\n만나는 피드',
    text: '관심 있는 번치를 팔로우하고,\n다른 사람들은 어떻게 함께하는지\n둘러보세요.',
    phone: { desktop: feedPhone, mobile: feedPhoneMobile },
    phoneLabel: '여러 번치의 번들이 올라온 피드 화면',
  },
  {
    number: '02',
    title: '함께 가고 싶은 곳은\n미리 콕!',
    text: '마음에 드는 장소를 콕해 보세요.\n우리 번치에 저장돼 멤버들과\n함께 볼 수 있어요.',
    phone: { desktop: kokPhone, mobile: kokPhoneMobile },
    phoneLabel: '번들의 장소를 골라 콕하는 화면',
  },
];
