import gsap from 'gsap';
import { useEffect, useRef, type CSSProperties } from 'react';
import { CTA_STEP } from '../10-cta/ctaLayout';

const FADE_HEIGHT = 60;
/** 10 CTA의 아래쪽. 푸터 글자를 덮지 않을 만큼만 남겨 끊긴 느낌을 덜어 줌 */
const CTA_BOTTOM_HEIGHT = 20;
const FADE_BLUR = 1;

// 선형보다 가장자리에서 빨리 옅어지는 곡선. 띠처럼 보이지 않게
const EASE: readonly (readonly [number, number])[] = [
  [0, 1],
  [0.19, 0.738],
  [0.34, 0.541],
  [0.47, 0.382],
  [0.565, 0.278],
  [0.65, 0.194],
  [0.73, 0.126],
  [0.802, 0.075],
  [0.861, 0.042],
  [0.91, 0.021],
  [0.952, 0.008],
  [0.982, 0.002],
  [1, 0],
];

type Edge = 'top' | 'bottom';

function toward(edge: Edge) {
  return edge === 'top' ? 'to bottom' : 'to top';
}

function colorFade(edge: Edge) {
  const stops = EASE.map(
    ([at, alpha]) =>
      `color-mix(in srgb, var(--color-surface-inversed-strong) ${Math.round(alpha * 100)}%, transparent) ${Math.round(at * 100)}%`,
  );
  return `linear-gradient(${toward(edge)}, ${stops.join(', ')})`;
}

function edgeStyle(edge: Edge, layer: 'blur' | 'color', height: number | string): CSSProperties {
  const base: CSSProperties = { [edge]: 0, height };
  if (layer === 'color') return { ...base, backgroundImage: colorFade(edge) };
  const mask = `linear-gradient(${toward(edge)}, black, transparent)`;
  return {
    ...base,
    backdropFilter: `blur(${FADE_BLUR}px)`,
    WebkitBackdropFilter: `blur(${FADE_BLUR}px)`,
    maskImage: mask,
    WebkitMaskImage: mask,
  };
}

// iPhone Safari는 제자리에 붙잡힌 장면을 상태 표시줄·주소창 칸에 그리지 않아 경계가 잘려 보임.
// 경계를 바탕색으로 흐려 잘린 자리를 가림. 다른 브라우저는 잘리지 않아 Safari에서만
const EDGE_CLASS =
  'pointer-events-none absolute inset-x-0 hidden supports-[-webkit-touch-callout:none]:block motion-reduce:hidden';

const layers = (edge: Edge, height: number | string) =>
  (['blur', 'color'] as const).map((layer) => (
    <div key={layer} aria-hidden className={EDGE_CLASS} style={edgeStyle(edge, layer, height)} />
  ));

/** 10 CTA에서는 아래 끝이 단색 바탕이라 잘린 자리가 없고 푸터 글자를 덮으므로 아래쪽을 얇게 줄임 */
export function EdgeFade({ getStep }: { getStep: () => number }) {
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let isThin = false;
    const check = () => {
      const shouldThin = getStep() >= CTA_STEP;
      if (shouldThin === isThin || !bottomRef.current) return;
      isThin = shouldThin;
      bottomRef.current.style.height = `${shouldThin ? CTA_BOTTOM_HEIGHT : FADE_HEIGHT}px`;
    };
    gsap.ticker.add(check);
    return () => gsap.ticker.remove(check);
  }, [getStep]);

  return (
    <>
      {layers('top', FADE_HEIGHT)}
      <div
        ref={bottomRef}
        className="pointer-events-none absolute inset-x-0 bottom-0"
        style={{ height: FADE_HEIGHT }}
      >
        {layers('bottom', '100%')}
      </div>
    </>
  );
}
