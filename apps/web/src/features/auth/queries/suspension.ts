import { queryOptions, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { sharedKeys } from '@/shared/query/keys';
import { getMySuspension } from '../api/suspension';
import { authKeys } from './keys';
import { type SessionData, isOnboardingSession } from './session';

/** 내 이용 제한 정보. 제한 중이 아니면 null */
export const suspensionQueryOptions = () =>
  queryOptions({
    queryKey: authKeys.suspension(),
    queryFn: ({ signal }) => getMySuspension(signal),
    // 앱으로 돌아올 때마다 다시 받음(기능명세서 1.6.1). 기본 5분이면 해제 응답(null) 뒤 확인에 실패한 화면이 복귀해도 남음
    // 이용 제한 회원은 이 화면만 쓰고 요청은 작은 GET 하나(세션 확인도 이용 제한이면 staleTime 0)
    staleTime: 0,
  });

/**
 * 회원 이용 제한 화면의 제한 정보. 실패해도 앱으로 돌아오면(포커스) 다시 받음(기능명세서 1.6.1)
 * 서버가 「제한 중이 아님」(null)이라고 하면 세션 확인을 다시 읽어 가드(`AuthGate`)가 도착지로 보내게 함
 * 다시 읽기가 실패하거나 세션 확인이 여전히 제한이라고 하면 `releaseCheckFailed`(화면은 실패와 같게 다룸). 다음에 제한 정보를 다시 받으면(다시 시도 포함) 또 시도
 */
export function useMySuspension() {
  const queryClient = useQueryClient();
  const { data, isPending, isError, isFetching, dataUpdatedAt, refetch } =
    useQuery(suspensionQueryOptions());
  const released = data === null;
  // 실패한 확인이 어느 응답에 대한 것이었는지. 새 응답이 오면 자연히 풀림
  const [failedFor, setFailedFor] = useState<number | null>(null);

  useEffect(() => {
    if (!released) return;
    let active = true;
    const markFailed = () => {
      if (active) setFailedFor(dataUpdatedAt);
    };
    queryClient
      .invalidateQueries(
        // 가드가 지켜보지 않는 순간에도 실제로 다시 읽어 결과를 판정
        { queryKey: sharedKeys.session(), refetchType: 'all' },
        { throwOnError: true },
      )
      .then(() => {
        const session = queryClient.getQueryData<SessionData>(sharedKeys.session());
        // 비로그인(null)이면 가드가 로그인으로 보내므로 실패 아님
        if (session != null && !isOnboardingSession(session)) markFailed();
      })
      .catch(markFailed);
    return () => {
      active = false;
    };
  }, [released, dataUpdatedAt, queryClient]);

  return {
    data,
    isPending,
    isError,
    isFetching,
    refetch,
    releaseCheckFailed: released && failedFor === dataUpdatedAt,
  };
}
