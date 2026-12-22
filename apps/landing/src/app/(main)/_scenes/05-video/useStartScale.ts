import { useLayoutEffect, useRef } from 'react';
import type { StageLayout } from '@/lib/stageLayout';
import { getStartScale, getStartShade } from './videoLayout';

/** 창 크기가 바뀔 때마다 처음 박스에 맞는 영상과 그라데이션의 배율을 CSS 변수로 기록 */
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
      const shade = getStartShade(layout, stage.offsetWidth, offsetHeight);
      scene.style.setProperty('--start-scale', String(scale));
      scene.style.setProperty('--start-shade', String(shade));
    };
    const observer = new ResizeObserver(update);
    observer.observe(scene);
    observer.observe(stage);
    update();
    return () => observer.disconnect();
  }, [layout]);

  return sceneRef;
}
