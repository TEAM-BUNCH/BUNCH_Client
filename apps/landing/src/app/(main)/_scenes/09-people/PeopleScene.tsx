import type { CSSProperties, ReactNode } from 'react';
import Image from 'next/image';
import photoDesktop from '@/assets/photo15.webp';
import photoMobile from '@/assets/photo15Mobile.webp';
import { stagePx, type StageLayout } from '@/lib/stageLayout';
import {
  MARK_SHAPES,
  MARKS,
  PEOPLE_TITLE,
  ROW_HEIGHT,
  TILE,
  TILES,
  TITLE_PLACE,
  type MarkColor,
} from './peopleLayout';
import { TypedTitle } from './TypedTitle';

// 가운데 6px 점에서 화면 가득(`--photo-grow` 0→1). 모서리는 짧은 변의 14%에서 0으로(`--photo-corner` 1→0)
const PHOTO_CLIP = {
  clipPath: `inset(calc((1 - var(--photo-grow)) * (50% - ${stagePx(3)})) round calc(0.14 * min(100vw, 100lvh) * var(--photo-corner)))`,
} as CSSProperties;

// 모바일은 세로 사진을 따로 씀(시안 M09-1)
const PHOTO = {
  desktop: { src: photoDesktop, width: 1024, height: 1024 },
  mobile: { src: photoMobile, width: 697, height: 1024 },
};

const TITLE_CLASS =
  'typography-title-2-medium desktop:typography-display-1-medium absolute inset-x-0 text-center';

/** 09 소중한 사람들. 사진이 점에서 화면 가득 커지고 마크와 제목이 나타난 뒤 검은 타일로 덮임 */
export function PeopleScene({ layout }: { layout: StageLayout }) {
  return (
    <div data-people="scene" className="pointer-events-none absolute inset-0 opacity-0">
      <Photo layout={layout} isMoving />
      <Frame>
        <Marks isMoving />
        <Tiles />
      </Frame>
      <TypedTitle
        data-people="title"
        lines={PEOPLE_TITLE}
        isTyped={layout === 'desktop'}
        className={`${TITLE_CLASS} ${TITLE_PLACE[layout]} ${layout === 'mobile' ? 'opacity-0' : ''}`}
      />
    </div>
  );
}

/** 동작 줄이기에서 보이는 정지 화면. 사진이 화면을 채우고 마크와 제목이 다 나온 상태(시안 09-1) */
export function StillPeopleScene({ layout }: { layout: StageLayout }) {
  return (
    <>
      <Photo layout={layout} />
      <Frame>
        <Marks />
      </Frame>
      <TypedTitle
        lines={PEOPLE_TITLE}
        isTyped={false}
        className={`${TITLE_CLASS} ${TITLE_PLACE[layout]}`}
      />
    </>
  );
}

function Photo({ layout, isMoving = false }: { layout: StageLayout; isMoving?: boolean }) {
  return (
    <div
      data-people="photo"
      className={`absolute top-[calc(50%-50svh)] left-[calc(50%-50vw)] h-lvh w-screen overflow-hidden ${isMoving ? 'opacity-0' : '[--photo-corner:0] [--photo-grow:1]'}`}
      style={PHOTO_CLIP}
    >
      <Image
        data-people="photo-image"
        {...PHOTO[layout]}
        alt="파란 하늘 아래 손을 맞잡은 두 사람"
        unoptimized
        fetchPriority="low"
        className={`size-full object-cover ${isMoving ? 'will-change-transform' : ''}`}
      />
      {/* 시안 09-1의 검은 막 10%는 사진 파일에 구워 둠(덮는 층을 처음 그릴 때 멈춤). 타일이 차는 09-2는 10%를 더해 약 20% */}
      <span
        aria-hidden="true"
        data-people="dim"
        className="bg-primitive-black-alpha-10 absolute inset-0 opacity-0"
      />
    </div>
  );
}

/** 시안 09 프레임 좌표를 쓰는 틀. 모바일은 PC 프레임을 92%로 줄여 가운데만 보임 */
function Frame({ children }: { children: ReactNode }) {
  return (
    <div
      aria-hidden="true"
      className="desktop:top-8.5 desktop:left-0 desktop:scale-100 absolute top-0 -left-474.5 h-883 w-1440 origin-top-left scale-[0.9196]"
    >
      {children}
    </div>
  );
}

const MARK_FILL: Record<MarkColor, string> = {
  orange: 'fill-primitive-orange-400',
  red: 'fill-primitive-mark-red',
  green: 'fill-primitive-green-400',
  cyan: 'fill-primitive-mark-cyan',
  purple: 'fill-primitive-mark-purple',
  yellow: 'fill-primitive-mark-yellow',
  pink: 'fill-primitive-pink-300',
  bunch: 'fill-primitive-bunch-400',
};

function Marks({ isMoving = false }: { isMoving?: boolean }) {
  return MARKS.map(([x, y, size, shape, color]) => (
    <svg
      key={`${x}-${y}`}
      data-people="mark"
      data-row={Math.floor(y / ROW_HEIGHT)}
      viewBox="0 0 5 5"
      shapeRendering="crispEdges"
      className={`absolute ${MARK_FILL[color]} ${isMoving ? 'opacity-0 will-change-transform' : ''}`}
      style={{ left: stagePx(x), top: stagePx(y), width: stagePx(size), height: stagePx(size) }}
    >
      {MARK_SHAPES[shape]?.map(([column, row]) => (
        <rect key={`${column}${row}`} x={column} y={row} width="1" height="1" />
      ))}
    </svg>
  ));
}

function Tiles() {
  return TILES.map(({ x, y, order }) => (
    <span
      key={`${x}-${y}`}
      data-people="tile"
      data-order={order}
      className="bg-primitive-gray-900 absolute opacity-0"
      style={{
        left: stagePx(x),
        top: stagePx(y),
        width: stagePx(TILE.size),
        height: stagePx(TILE.size),
      }}
    />
  ));
}
