import type { CSSProperties, ReactNode, RefObject } from 'react';
import Image from 'next/image';
import { stagePx, type StageLayout } from '@/lib/stageLayout';
import { PANEL_STEP, RING, RING_CANVAS_HEIGHT, RING_FRAME, RING_PANELS } from './ringLayout';
import { useRing } from './useRing';

// 반지름 34.7, 가운데에서 양쪽으로 약 70도씩 벌어진 호
const GAUGE_PATH = 'M13.1 33.2A34.7 34.7 0 0 1 77.7 33.2';
// 정면 사진은 그대로 두고 양옆 사진은 바깥으로 갈수록 어두워지는 정도(시안 값)
const SHADE_STOPS = [
  [18, 70],
  [255, 15],
  [365, 0],
  [1075, 0],
  [1185, 15],
  [1422, 70],
] as const;
const SHADE = `linear-gradient(to right, ${SHADE_STOPS.map(
  ([x, percent]) =>
    `color-mix(in srgb, var(--color-surface-inversed-strong) ${percent}%, transparent) calc(50% + ${stagePx(x - 720)})`,
).join(', ')})`;

type RingSceneProps = { layout: StageLayout; getStep: () => number };

/** 04 3D 링. 등장과 퇴장은 타임라인이 정함 */
export function RingScene({ layout, getStep }: RingSceneProps) {
  const { canvasRef, plainRingRef, gaugeRef, isPlain } = useRing(getStep);

  return (
    <div data-ring="scene" className="pointer-events-none absolute inset-0 opacity-0">
      <RingFrame layout={layout}>
        <canvas
          ref={canvasRef}
          className="absolute left-0 w-screen -translate-1/2"
          style={{ height: stagePx(RING_CANVAS_HEIGHT) }}
        />
        {isPlain && <PlainRing movingRef={plainRingRef} />}
      </RingFrame>
      <RingCopy gaugeRef={gaugeRef} />
    </div>
  );
}

/** 동작 줄이기에서 보이는 정지 화면 */
export function StillRingScene({ layout }: { layout: StageLayout }) {
  return (
    <>
      <RingFrame layout={layout}>
        <PlainRing />
      </RingFrame>
      <RingCopy />
    </>
  );
}

/** 링의 정면 중심을 원점으로 두는 틀. 모바일에서는 틀 전체를 줄임 */
function RingFrame({ layout, children }: { layout: StageLayout; children: ReactNode }) {
  const { left, top, scale } = RING_FRAME[layout];

  return (
    <div
      aria-hidden="true"
      className="absolute"
      style={
        { left: stagePx(left), top: stagePx(top), '--frame-px': stagePx(scale) } as CSSProperties
      }
    >
      <div className="relative [--stage-px:var(--frame-px)]">
        {children}
        <div
          className="absolute left-0 w-screen -translate-1/2"
          style={{ height: stagePx(RING_CANVAS_HEIGHT), background: SHADE }}
        />
      </div>
    </div>
  );
}

type PlainRingProps = {
  /** 움직이는 화면에서 링을 돌릴 때 사용. 없으면 정면과 양옆 사진만 정지 */
  movingRef?: RefObject<HTMLDivElement | null>;
};

/** 휘지 않는 사진을 둥글게 세운 링. 동작 줄이기의 정지 화면과 WebGL을 쓸 수 없는 기기에서 사용 */
function PlainRing({ movingRef }: PlainRingProps) {
  const { radius, perspective, panelWidth, panelHeight, panelRadius } = RING;

  return (
    <div className="absolute" style={{ perspective: stagePx(perspective) }}>
      <div
        ref={movingRef}
        className="transform-3d"
        style={{
          transform: `translateZ(${stagePx(-radius)}) rotateY(var(--ring-angle, 0deg))`,
        }}
      >
        {RING_PANELS.map(
          ({ position, photo }) =>
            (movingRef || Math.abs(position) <= 1) && (
              <div
                key={position}
                className="absolute overflow-hidden backface-hidden"
                style={{
                  left: stagePx(-panelWidth / 2),
                  top: stagePx(-panelHeight / 2),
                  width: stagePx(panelWidth),
                  height: stagePx(panelHeight),
                  borderRadius: stagePx(panelRadius),
                  transform: `rotateY(${position * PANEL_STEP}deg) translateZ(${stagePx(radius)})`,
                }}
              >
                <Image src={photo} alt="" fill unoptimized className="object-cover" />
              </div>
            ),
        )}
      </div>
    </div>
  );
}

function RingCopy({ gaugeRef }: { gaugeRef?: RefObject<SVGPathElement | null> }) {
  return (
    <div className="desktop:top-632 absolute inset-x-0 top-505 text-center">
      <svg
        aria-hidden="true"
        viewBox="0 0 90 45"
        fill="none"
        strokeWidth="1.4"
        strokeLinecap="round"
        className="mx-auto h-45 w-90"
      >
        <path d={GAUGE_PATH} className="stroke-primitive-gray-700" />
        <path
          ref={gaugeRef}
          d={GAUGE_PATH}
          pathLength="1"
          // 빈틈을 선보다 길게 두어 비었을 때 다음 선의 둥근 끝이 점으로 보이지 않게 함
          strokeDasharray="1 2"
          strokeDashoffset={gaugeRef ? 1 : 0.5}
          className="stroke-primitive-gray-100"
        />
      </svg>
      <h2 className="typography-label-1-medium desktop:typography-heading-2-medium mt-12">
        함께한 날이라면,
        <br />
        무엇이든 번들이 될 수 있어요
      </h2>
    </div>
  );
}
