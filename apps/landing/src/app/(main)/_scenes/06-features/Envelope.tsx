import type { ReactNode } from 'react';

// 봉투 그림의 색(시안 값). [위쪽, 아래쪽]
const GRADIENT = {
  paper: ['#ffffff', '#eef0ff'],
  inside: ['#dfe2ff', '#cbcefb'],
  side: ['#f1f2ff', '#e3e6ff'],
  bottom: ['#f8f9ff', '#edefff'],
  flap: ['#ffffff', '#f7f8ff'],
} as const;

const getFill = (name: keyof typeof GRADIENT) => `url(#envelope-${name})`;

const FLAP_PATH =
  'M0 10C0 3.333 3.333 0 10 0H132C138.667 0 142 3.333 142 10V11L82 61C74.667 66.667 67.333 66.667 60 61L0 11Z';

// 스티커는 정사각형 칸으로 그린 글자 b. 칸 번호 [가로, 세로]
const STICKER_CELL = 4.798;
const STICKER_B = [
  [0, 0],
  [0, 1],
  [0, 2],
  [1, 2],
  [2, 2],
  [0, 3],
  [3, 3],
  [0, 4],
  [3, 4],
  [1, 5],
  [2, 5],
];
const STICKER_HOLE = [
  [1, 3],
  [2, 3],
  [1, 4],
  [2, 4],
];

const getCellPath = (cells: number[][], offset: number, size: number) =>
  cells
    .map(([x = 0, y = 0]) => {
      const [left, top] = [x * STICKER_CELL + offset, y * STICKER_CELL + offset];
      return `M${left.toFixed(2)} ${top.toFixed(2)}h${size}v${size}h-${size}z`;
    })
    .join('');

/**
 * 봉투가 열리고 편지가 올라오는 그림. 재생이 끝나면(마우스가 떠나면) 편지부터 들어가고 닫힘.
 * 클래스의 기본 시간이 닫힐 때, `play:`가 열릴 때의 순서
 */
export function Envelope() {
  return (
    <svg
      viewBox="0 0 142 104"
      className="desktop:top-209.75 desktop:left-321.75 desktop:w-142 absolute top-137 left-221.75 w-93.75 origin-top-left rotate-6 overflow-visible"
    >
      <defs>
        {Object.entries(GRADIENT).map(([name, [from, to]]) => (
          <linearGradient key={name} id={`envelope-${name}`} x1="0" y1="0" x2="0" y2="1">
            <stop stopColor={from} />
            <stop offset="1" stopColor={to} />
          </linearGradient>
        ))}
      </defs>
      <rect width="142" height="104" rx="10" fill={getFill('paper')} />
      <Fold className="play:delay-400 play:duration-400 play:ease-[cubic-bezier(0,0,0.25,1)] play:scale-y-100 origin-bottom scale-y-0 delay-450 duration-400 ease-[cubic-bezier(0.45,0,1,1)]">
        <path d={FLAP_PATH} transform="scale(1 -1)" fill={getFill('inside')} />
      </Fold>
      {/* SVG 안이라 px가 viewBox 단위. calc로 감싸 시안 숫자(--spacing) 변환을 막음 */}
      <g className="play:translate-y-[calc(-30px)] play:delay-600 play:duration-1000 play:ease-[cubic-bezier(0.22,0.9,0.3,1)] transition-[translate] duration-600 ease-[cubic-bezier(0.45,0,0.25,1)]">
        <rect
          x="5"
          y="12"
          width="132"
          height="82"
          rx="4"
          fill="#ffffff"
          className="drop-shadow-[0_2px_6px_rgb(40_46_140/18%)]"
        />
        <path
          d="M20.5 26.5h101M20.5 37.5h89M20.5 48.5h63"
          className="stroke-primitive-bunch-100"
          strokeWidth="3"
          strokeLinecap="round"
        />
        <rect x="111" y="22" width="14" height="14" rx="4" className="fill-primitive-bunch-400" />
      </g>
      <path
        d="M0 8L56 55C60 58.333 60 61.667 56 65L0 100ZM142 8L86 55C82 58.333 82 61.667 86 65L142 100Z"
        fill={getFill('side')}
      />
      <path
        d="M0 95L59 58.5C67 53.833 75 53.833 83 58.5L142 95C142 101 138.667 104 132 104H10C3.333 104 0 101 0 95Z"
        fill={getFill('bottom')}
      />
      <Fold className="play:delay-0 play:duration-400 play:ease-[cubic-bezier(0.45,0,1,1)] play:scale-y-0 origin-top delay-850 duration-400 ease-[cubic-bezier(0,0,0.25,1)]">
        <path d={FLAP_PATH} fill={getFill('flap')} />
        <path d="M12 1.2H130" stroke="#ffffff" strokeOpacity="0.9" />
      </Fold>
      <g className="play:-translate-y-[calc(14px)] play:opacity-0 play:delay-0 transition-[translate,opacity] delay-850 duration-300 ease-[cubic-bezier(0.45,0,1,1)]">
        <g transform="matrix(0.990268 0.139173 -0.139173 0.990268 61.18 39.09)">
          <path
            d={getCellPath([...STICKER_B, ...STICKER_HOLE], 0, 11.27)}
            className="fill-primitive-bunch-400"
          />
          <path d={getCellPath(STICKER_B, 3.24, 4.82)} fill="#ffffff" />
        </g>
      </g>
    </svg>
  );
}

/** 봉투 덮개의 한 면. 위나 아래 모서리를 축으로 접힘 */
function Fold({ className, children }: { className: string; children: ReactNode }) {
  return <g className={`transition-[scale] transform-fill ${className}`}>{children}</g>;
}
