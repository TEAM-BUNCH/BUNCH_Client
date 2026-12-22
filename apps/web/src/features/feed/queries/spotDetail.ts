import { queryOptions, skipToken, useQueryClient } from '@tanstack/react-query';
import { isUnavailableTarget } from '@/shared/api/client/errorStatus';
import { refetchOnEntry } from '@/shared/query/refetchOnEntry';
import { getAd } from '../api/advertisement';
import { feedKeys } from './keys';

/**
 * BUNCH SPOT 상세(6.1.8). 명의를 알기 전(undefined)에는 요청하지 않음
 * 진입 때마다 콕 여부를 새로 받음(6.1.8 상세 6, 기본 staleTime 5분과 달리). 미리 받아 둔 값은 바로 그리고 뒤에서 맞춤
 */
export const spotDetailQueryOptions = (adId: string, viewerId: string | null | undefined) =>
  queryOptions({
    queryKey: feedKeys.spot(adId, viewerId ?? null),
    queryFn: viewerId === undefined ? skipToken : ({ signal }) => getAd(adId, signal),
    refetchOnMount: refetchOnEntry,
  });

/** 상세로 가기 전에 미리 받음(번들 상세와 같은 이유: 상세가 바로 그려져야 카드 사진이 첫 사진으로 이어짐). 실패는 reject */
export function usePrefetchSpotDetail() {
  const queryClient = useQueryClient();
  return (adId: string, viewerId: string | null) =>
    queryClient.ensureQueryData(spotDetailQueryOptions(adId, viewerId));
}

/**
 * 미리 받은 상세가 이미 「볼 수 없음」(404·403·400)인지. 그렇다면 다시 누를 때 새로 확인하도록 실패 결과를 지움
 * 카드를 누를 때 상세를 열지 않고 안내할지 고름(6.1.8 예외 1)
 */
export function useTakeSpotUnavailable() {
  const queryClient = useQueryClient();
  return (adId: string, viewerId: string | null) => {
    const { queryKey } = spotDetailQueryOptions(adId, viewerId);
    if (!isUnavailableTarget(queryClient.getQueryState(queryKey)?.error)) return false;
    queryClient.removeQueries({ queryKey, exact: true });
    return true;
  };
}
