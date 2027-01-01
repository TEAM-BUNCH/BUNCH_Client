import { useSyncExternalStore } from 'react';

// 끊긴 동안은 서버 안내(60초 이상)대로 확인
export const DISCONNECTED_POLL_MS = 60_000;
// ponytail: 서버가 권한 없는 구독·만료된 세션을 알리지 않고 버려, 연결 중에도 가끔 확인. 구독 성공 응답이 생기면 중단
export const CONNECTED_POLL_MS = 5 * 60_000;

let connected = false;
const listeners = new Set<() => void>();

export const setLiveConnected = (next: boolean) => {
  if (connected === next) return;
  connected = next;
  listeners.forEach((listener) => listener());
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

/** 머무는 동안 다시 확인하는 간격. 실시간 신호를 받는 동안은 길게 */
export const useLivePollMs = () =>
  useSyncExternalStore(
    subscribe,
    () => (connected ? CONNECTED_POLL_MS : DISCONNECTED_POLL_MS),
    () => DISCONNECTED_POLL_MS,
  );

/**
 * 다른 멤버의 변경을 보이는 화면에 반영하는 조회 설정(들어올 때·앱 복귀 때·보이는 동안 주기로, 가려지면 멈춤)
 * 요청이 가벼운 단건 query에만 씀
 */
export const useLiveRefresh = () => ({ staleTime: 0, refetchInterval: useLivePollMs() });
