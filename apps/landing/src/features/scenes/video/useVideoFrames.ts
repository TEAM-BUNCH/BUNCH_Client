import gsap from 'gsap';
import { useEffect, useRef } from 'react';
import { loadVideoFrames, type VideoFrames } from './videoFrames';
import { getFrameIndex, VIDEO_STEP } from './videoLayout';

/** 장면 시각에 맞는 영상 프레임을 canvas에 그림 */
export function useVideoFrames(getStep: () => number) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let frames: VideoFrames | undefined;

    const tick = () => {
      const step = getStep();
      if (step < VIDEO_STEP.load || !canvasRef.current) return;

      frames ??= loadVideoFrames(canvasRef.current);
      frames.draw(getFrameIndex(step));
    };

    gsap.ticker.add(tick);
    return () => {
      gsap.ticker.remove(tick);
      frames?.dispose();
    };
  }, [getStep]);

  return canvasRef;
}
