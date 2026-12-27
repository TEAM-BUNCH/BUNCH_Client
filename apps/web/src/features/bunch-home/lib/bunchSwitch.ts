import type { BunchSummary } from './types';

/** 번치 전환 시트의 항목 상태. 지금 번치가 먼저(지금 번치의 이용 제한 5.2.6은 번치 화면 담당) */
export function switchStatus(bunch: Pick<BunchSummary, 'id' | 'access'>, currentId: string) {
  if (bunch.id === currentId) return 'current';
  if (bunch.access !== 'active') return 'unavailable';
  return 'default';
}

/**
 * 번치 탭 두 번 누르기로 갈 번치: 전환 목록에서 지금 번치 다음으로 최근에 쓴 번치(서버 lastUsedAt 순)
 * 소속 번치가 하나뿐이거나 들어갈 수 있는 번치가 없으면 없음
 */
export function recentBunchIdOf(
  bunches: readonly Pick<BunchSummary, 'id' | 'access'>[],
  currentId: string,
) {
  return bunches.find((bunch) => bunch.id !== currentId && bunch.access === 'active')?.id;
}
