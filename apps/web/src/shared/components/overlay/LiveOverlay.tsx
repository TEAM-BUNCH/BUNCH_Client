'use client';

import { type ReactNode, useSyncExternalStore } from 'react';

/** 화면이 다시 그려진 횟수를 알리는 저장소(`useScreenOverlay`가 만듦) */
type Store = { subscribe: (_listener: () => void) => () => void; getVersion: () => number };

const ignore = () => () => {};
const fixedVersion = () => 0;

/** `live`면 화면이 다시 그려질 때마다 열린 창도 다시 그림 */
export function LiveOverlay({
  store,
  live,
  render,
}: {
  store: Store;
  live: boolean;
  render: () => ReactNode;
}) {
  // React Compiler가 `render()` 결과를 `render`가 같으면 재사용해 열린 창이 갱신되지 않아 이 컴포넌트만 제외
  'use no memo';
  useSyncExternalStore(live ? store.subscribe : ignore, live ? store.getVersion : fixedVersion);
  return render();
}
