import { useSyncExternalStore } from 'react';
import type { StageLayout } from '@/lib/stageLayout';
import { MEDIA_QUERY } from '@/constants/mediaQuery';

const WATCHED_QUERIES = [MEDIA_QUERY.desktop, MEDIA_QUERY.reducedMotion];

const subscribe = (onChange: () => void) => {
  const lists = WATCHED_QUERIES.map((query) => window.matchMedia(query));
  lists.forEach((list) => list.addEventListener('change', onChange));
  return () => lists.forEach((list) => list.removeEventListener('change', onChange));
};

const getLayout = (): StageLayout =>
  window.matchMedia(MEDIA_QUERY.desktop).matches ? 'desktop' : 'mobile';

const getIsStill = () => window.matchMedia(MEDIA_QUERY.reducedMotion).matches;

/** 지금 창에 맞는 배치와 동작 줄이기 여부. 화면 크기를 모르는 서버 렌더에서는 배치가 `null` */
export function useStageLayout() {
  const layout = useSyncExternalStore<StageLayout | null>(subscribe, getLayout, () => null);
  const isStill = useSyncExternalStore(subscribe, getIsStill, () => false);
  return { layout, isStill };
}
