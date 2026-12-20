import { useLayoutEffect, useRef } from 'react';
import type { StageLayout } from '../lib/stage';
import { getStartScale } from './videoLayout';

/** 창 크기가 바뀔 때마다 처음 박스에 맞는 영상의 배율을 `--start-scale`로 기록 */
export function useStartScale(layout: StageLayout) {
  const sceneRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const scene = sceneRef.current;
    const stage = scene?.parentElement;
    if (!scene || !stage) return;

    const update = () => {
      const { offsetWidth, offsetHeight } = scene;
      if (!offsetWidth || !offsetHeight) return;
      const scale = getStartScale(layout, stage.offsetWidth, offsetWidth, offsetHeight);
      scene.style.setProperty('--start-scale', String(scale));
    };
    const observer = new ResizeObserver(update);
    observer.observe(scene);
    observer.observe(stage);
    update();
    return () => observer.disconnect();
  }, [layout]);

  return sceneRef;
}
