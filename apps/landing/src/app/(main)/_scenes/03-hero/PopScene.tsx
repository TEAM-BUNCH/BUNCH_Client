import Image from 'next/image';
import { useLayoutEffect, useRef, type CSSProperties } from 'react';
import phoneBundle from '@/assets/phoneBundle.webp';
import { stagePx, type StageLayout } from '@/lib/stageLayout';
import { CARD } from '../02-carousel/cardStrip';
import { CAROUSEL_PHOTOS } from '../02-carousel/carouselPhotos';
import { createPopPlacer } from './placePopScene';
import {
  BOX,
  CARD_SHADOW,
  PHONE,
  PHONE_PHOTO,
  PHONE_SHADOW,
  POP_AREA,
  POP_CARDS,
  POP_FRAME,
} from './popLayout';
import { POP_STEP } from './popMotion';

const CARD_STYLE = { width: stagePx(CARD.width), height: stagePx(CARD.height) };
const CARD_CLASS = 'absolute top-0 left-0 opacity-0';
// 정지 화면에서 시안과 같은 사진을 쓰기 위한 번호. 뒤의 카드부터
const STILL_PHOTOS = [5, 4, 3, 2];
// 폰이 위로 날아갈 때 박스 밖으로 나가도 보이도록 위와 왼쪽으로 넓힌 길이
const FLY_ROOM = 1100;

type PopSceneProps = {
  layout: StageLayout;
  /** 캐러셀이 멈췄을 때 폰 화면에 있는 사진 번호 */
  activeIndex: number;
  /** 사진을 받아도 되는 시각인지 여부 */
  isNear: boolean;
};

/** 03 팝 카드. 시작 상태는 타임라인이 정함 */
export function PopScene({ layout, activeIndex, isNear }: PopSceneProps) {
  const count = CAROUSEL_PHOTOS.length;
  const photoIndexes = POP_CARDS.map(({ slot }) => (activeIndex + slot + count) % count);

  return (
    <>
      <div data-pop="scene" className="pointer-events-none invisible absolute inset-0">
        <PopStage layout={layout} photoIndexes={isNear ? photoIndexes : []} />
      </div>
      <PopCopy />
    </>
  );
}

/** 동작 줄이기에서 보이는 정지 화면 */
export function StillPopScene({ layout }: { layout: StageLayout }) {
  const rootRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (rootRef.current) createPopPlacer(rootRef.current, layout)(POP_STEP.rest);
  }, [layout]);

  return (
    <div ref={rootRef}>
      <PopStage layout={layout} photoIndexes={STILL_PHOTOS} />
      <PopCopy isStill />
    </div>
  );
}

function PopCopy({ isStill = false }: { isStill?: boolean }) {
  return (
    <div
      data-pop="copy"
      className={`desktop:top-355.5 desktop:left-112 absolute top-126 left-16 whitespace-nowrap ${isStill ? '' : 'opacity-0'}`}
    >
      <h2 className="typography-title-3-medium desktop:typography-heading-1-medium">
        혼자가 아닌 우리의 기록,
        <br />
        함께한 순간이 모이는 곳
      </h2>
      <p className="typography-caption-3-regular desktop:mt-20 desktop:typography-body-1-regular text-primitive-gray-400 mt-12 opacity-80">
        친구, 연인과 우리만의 공간을 만들고,
        <br />
        함께한 순간을 사진과 이야기로 기록해 보세요.
      </p>
    </div>
  );
}

type PopStageProps = { layout: StageLayout; photoIndexes: number[] };

/** 안쪽 좌표를 03 데스크톱 시안(1440×883)의 값으로 쓰는 틀. 모바일에서는 틀 전체를 줄임 */
function PopStage({ layout, photoIndexes }: PopStageProps) {
  const { left, top, scale } = POP_FRAME[layout];
  const photos = photoIndexes.flatMap((index) => CAROUSEL_PHOTOS[index] ?? []);
  // 모바일은 화면설계서에 따라 그림자 없이 표시
  const hasShadow = layout === 'desktop';

  return (
    <div
      aria-hidden="true"
      className="absolute"
      style={
        { left: stagePx(left), top: stagePx(top), '--frame-px': stagePx(scale) } as CSSProperties
      }
    >
      <div
        className="unit-stage relative [--stage-px:var(--frame-px)]"
        style={{ width: stagePx(POP_AREA.width), height: stagePx(POP_AREA.height) }}
      >
        <Phone photos={photos} />
        <div data-pop="cards" className="absolute inset-0">
          {hasShadow && (
            <div data-pop="phone-shadows" className="absolute inset-0">
              {POP_CARDS.map(({ slot }) => (
                <div
                  key={slot}
                  data-pop="phone-shadow"
                  className={`${CARD_CLASS} bg-black`}
                  style={{ ...CARD_STYLE, filter: `blur(${stagePx(PHONE_SHADOW.blur)})` }}
                />
              ))}
            </div>
          )}
          {POP_CARDS.map(({ slot }, index) => {
            const photo = photos[index];
            return (
              <div key={slot} className="absolute inset-0">
                {hasShadow && index === 1 && (
                  <div data-pop="card-shadows" className="absolute inset-0">
                    <div
                      data-pop="card-shadow"
                      className={`${CARD_CLASS} bg-black`}
                      style={{ ...CARD_STYLE, filter: `blur(${stagePx(CARD_SHADOW.blur)})` }}
                    />
                  </div>
                )}
                <div data-pop="card" className={`${CARD_CLASS} overflow-hidden`} style={CARD_STYLE}>
                  {photo && <CoverPhoto {...photo} />}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

type Photo = (typeof CAROUSEL_PHOTOS)[number];

function CoverPhoto({ image, anchor }: Photo) {
  return (
    <Image
      src={image}
      alt=""
      fill
      unoptimized
      fetchPriority="low"
      className="object-cover"
      style={{ objectPosition: anchor }}
    />
  );
}

/** 흰 박스와 그 안에 기울어 담긴 폰 */
function Phone({ photos }: { photos: Photo[] }) {
  const { x, y, width, height, radius, perspective, rotate } = PHONE_PHOTO;

  return (
    <div
      data-pop="box"
      className="absolute opacity-0"
      style={{
        left: stagePx(BOX.left),
        top: stagePx(BOX.top),
        width: stagePx(BOX.width),
        height: stagePx(BOX.height),
      }}
    >
      <div
        className="bg-surface-primary absolute inset-0"
        style={{ borderRadius: stagePx(BOX.radius) }}
      />
      <div
        className="absolute overflow-hidden"
        style={{
          // 둥근 모서리에 흰 박스가 실선처럼 비치지 않게 1px 넓힘
          right: stagePx(-1),
          bottom: stagePx(-1),
          left: stagePx(-FLY_ROOM),
          top: stagePx(-FLY_ROOM),
          borderBottomRightRadius: stagePx(BOX.radius),
        }}
      >
        <div data-pop="phone" className="absolute inset-0 opacity-0">
          <div
            className="absolute origin-top-left"
            style={{
              left: stagePx(FLY_ROOM + PHONE.left - BOX.left),
              top: stagePx(FLY_ROOM + PHONE.top - BOX.top),
              width: stagePx(PHONE.width),
              height: stagePx(PHONE.height),
              rotate: `${PHONE.angle}deg`,
            }}
          >
            {photos.length > 0 && (
              <Image src={phoneBundle} alt="" fill unoptimized fetchPriority="low" />
            )}
            <div
              className="absolute"
              style={{
                left: stagePx(x - width / 2),
                top: stagePx(y - height / 2),
                width: stagePx(width),
                height: stagePx(height),
                transform: `perspective(${stagePx(perspective)}) rotateX(${rotate[0]}deg) rotateY(${rotate[1]}deg) rotateZ(${rotate[2]}deg)`,
              }}
            >
              {POP_CARDS.map(({ slot }, index) => {
                const photo = photos[index];
                return (
                  <div
                    key={slot}
                    data-pop="photo"
                    className="absolute inset-0 overflow-hidden opacity-0"
                    style={{ borderRadius: stagePx(radius) }}
                  >
                    {photo && <CoverPhoto {...photo} />}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
