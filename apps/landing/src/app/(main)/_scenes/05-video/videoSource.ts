// 화면(videoLayout.ts)과 변환 스크립트(scripts/buildVideoFrames.ts)가 같이 쓰는 값.
// 스크립트를 Node.js로 바로 실행하므로 다른 파일을 import하지 않음

/** 영역의 왼쪽 위에서 잰 위치(px) */
export type Point = readonly [x: number, y: number];
/** 원본 프레임 번호와 그때의 세로 위치(px) */
type FloatPoint = readonly [frame: number, y: number];
export type VideoCard = {
  name: string;
  /** 날아오기 시작하는 프레임과 자리를 잡은 프레임. 이 구간만 프레임을 넘김 */
  first: number;
  rest: number;
  /** 카드가 움직이는 영역 */
  area: { left: number; top: number; width: number; height: number };
  /** 자리를 잡은 뒤 위아래로 떠다니는 카드에만 있는 값 */
  float?: {
    /** 자리를 잡은 카드의 꼭짓점(둥근 모서리를 펴서 잰 값). 왼쪽 위부터 시계 방향 */
    corners: readonly [Point, Point, Point, Point];
    /**
     * 움직임의 꼭짓점. 원본에서 쟀고, 영상이 끝난 뒤의 점은 같은 주기로 추정.
     * `rest`부터 마지막 프레임까지 모두 덮어야 카드가 튀지 않음
     */
    points: readonly FloatPoint[];
  };
};
export type VideoSource = {
  /** 원본 영상의 크기와 장수(60fps) */
  original: { width: number; height: number; frames: number };
  /** 원본을 줄여 화면에 쓰는 크기. 카드의 px 값은 모두 이 크기 기준 */
  width: number;
  height: number;
  /** 카드 프레임을 몇 장마다 하나씩 쓰는지. 먼저 받는 8장 간격과 맞도록 8의 약수 */
  interval: number;
  cards: readonly VideoCard[];
};

export const VIDEO_SOURCE: Record<'desktop' | 'mobile', VideoSource> = {
  desktop: {
    original: { width: 3840, height: 2244, frames: 360 },
    width: 2880,
    height: 1683,
    interval: 1,
    cards: [
      {
        name: 'left',
        first: 43,
        rest: 112,
        area: { left: 696, top: 377, width: 790, height: 580 },
        float: {
          corners: [
            [62, 307],
            [748, 42],
            [703.5, 274],
            [28.5, 530.5],
          ],
          points: [
            [112, 0.4],
            [188, -4.1],
            [282, 1.8],
            [376, -4.1],
          ],
        },
      },
      {
        name: 'right',
        first: 80,
        rest: 142,
        area: { left: 1566, top: 327, width: 795, height: 550 },
        float: {
          corners: [
            [63.5, 274],
            [749, 11],
            [705.5, 240],
            [32, 498.5],
          ],
          points: [
            [130, 0.5],
            [176, -2.4],
            [270, 3.5],
            [364, -2.4],
          ],
        },
      },
    ],
  },
  mobile: {
    original: { width: 1080, height: 1936, frames: 241 },
    width: 1080,
    height: 1936,
    // 휴대폰은 메모리와 데이터를 아끼려 초당 30장
    interval: 2,
    cards: [
      {
        name: 'left',
        first: 25,
        rest: 111,
        area: { left: 0, top: 600, width: 770, height: 480 },
      },
      {
        name: 'right',
        first: 57,
        rest: 129,
        area: { left: 300, top: 210, width: 780, height: 510 },
      },
    ],
  },
};

/** 자리를 잡은 프레임부터 거꾸로 세어 일정 간격으로 고른 프레임 번호 */
export const getCardFrames = ({ first, rest }: VideoCard, interval: number) =>
  Array.from(
    { length: Math.floor((rest - first) / interval) + 1 },
    (_, index) => rest - index * interval,
  );

export const getCardFile = (card: VideoCard, frame: number) =>
  `${card.name}${String(frame - card.first + 1).padStart(2, '0')}.webp`;
