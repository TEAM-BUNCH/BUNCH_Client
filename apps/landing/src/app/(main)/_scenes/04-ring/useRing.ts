import gsap from 'gsap';
import { useEffect, useRef, useState } from 'react';
import type { RingRenderer } from './ringRenderer';
import { getGauge, getTargetAngle, RING_STEP } from './ringLayout';

// 남은 각도를 초당 6배 속도로 따라가는 관성(프로토타입 값)
const FOLLOW_PER_SECOND = 6;
const MAX_FRAME_SECONDS = 0.064;
// 이보다 가까우면 다 따라간 것으로 보고 멈춤(도)
const SETTLED = 0.005;

/** 장면 시각에 맞춰 링을 돌리고 게이지를 채움 */
export function useRing(getStep: () => number) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const plainRingRef = useRef<HTMLDivElement>(null);
  const gaugeRef = useRef<SVGPathElement>(null);
  const [isPlain, setIsPlain] = useState(false);

  useEffect(() => {
    let renderer: RingRenderer | undefined;
    let isLoading = false;
    let isStopped = false;
    let angle = 0;

    const load = async () => {
      isLoading = true;
      try {
        const { createRingRenderer } = await import('./ringRenderer');
        if (!isStopped && canvasRef.current)
          // 연결이 끊긴 동안에는 휘지 않는 사진으로 대체
          renderer = createRingRenderer(canvasRef.current, setIsPlain);
      } catch {
        // WebGL을 쓸 수 없거나 파일을 받지 못하면 휘지 않는 사진으로 대체
        if (!isStopped) setIsPlain(true);
      }
    };

    const tick = (_time: number, deltaTime: number) => {
      const step = getStep();
      if (step >= RING_STEP.prepare && !isLoading) void load();
      if (step < RING_STEP.appear) {
        angle = 0;
        renderer?.draw(angle);
        return;
      }

      const target = getTargetAngle(step);
      const seconds = Math.min(deltaTime / 1000, MAX_FRAME_SECONDS);
      angle += (target - angle) * Math.min(1, seconds * FOLLOW_PER_SECOND);
      if (Math.abs(target - angle) < SETTLED) angle = target;

      renderer?.draw(angle);
      plainRingRef.current?.style.setProperty('--ring-angle', `${-angle}deg`);
      gaugeRef.current?.setAttribute('stroke-dashoffset', String(1 - getGauge(angle)));
    };

    gsap.ticker.add(tick);
    return () => {
      isStopped = true;
      gsap.ticker.remove(tick);
      renderer?.dispose();
    };
  }, [getStep]);

  return { canvasRef, plainRingRef, gaugeRef, isPlain };
}
