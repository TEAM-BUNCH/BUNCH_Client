import { type QueryClient, queryOptions, useQuery } from '@tanstack/react-query';
import { sharedKeys } from '@/shared/query/keys';
import { type MemberSuspension, getMySuspension } from '../api/suspension';
import { authKeys } from './keys';
import { type SessionData, isOnboardingSession } from './session';

/** 제한이 풀렸다는데 세션 확인으로 옮겨지지 못함. 캐시에만 두고 hook이 `releaseCheckFailed`로 풀어 줌 */
const RELEASE_CHECK_FAILED = 'RELEASE_CHECK_FAILED';

type SuspensionQueryData = MemberSuspension | null | typeof RELEASE_CHECK_FAILED;

/**
 * 제한이 풀렸다는 응답 뒤 세션 확인을 다시 읽어 가드(`AuthGate`)가 도착지로 보내게 함. 옮겨질 수 있으면 true
 * 실패를 던지지 않고 false로 돌려줌: 던지면 제한 조회째 재시도하고(세션 query 재시도와 곱해짐) 세션 query가 이미 보고한 실패를 또 보고함
 */
const confirmReleased = async (queryClient: QueryClient) => {
  try {
    await queryClient.invalidateQueries(
      // 가드가 지켜보지 않는 순간에도 실제로 다시 읽어 결과를 판정
      { queryKey: sharedKeys.session(), refetchType: 'all' },
      { throwOnError: true },
    );
  } catch {
    return false;
  }
  const session = queryClient.getQueryData<SessionData>(sharedKeys.session());
  // 비로그인(null)이면 가드가 로그인으로 보내므로 실패 아님
  return session == null || isOnboardingSession(session);
};

/** 내 이용 제한 정보. 제한 중이 아니면 세션 확인까지 다시 읽은 뒤 null, 그 확인에 실패하면 `RELEASE_CHECK_FAILED` */
export const suspensionQueryOptions = () =>
  queryOptions({
    queryKey: authKeys.suspension(),
    queryFn: async ({ signal, client }): Promise<SuspensionQueryData> => {
      const suspension = await getMySuspension(signal);
      if (suspension !== null) return suspension;
      return (await confirmReleased(client)) ? null : RELEASE_CHECK_FAILED;
    },
    // 앱으로 돌아올 때마다 다시 받음(기능명세서 1.6.1). 기본 5분이면 해제 확인에 실패한 화면이 복귀해도 남음
    // 이용 제한 회원은 이 화면만 쓰고 요청은 작은 GET 하나(세션 확인도 이용 제한이면 staleTime 0)
    staleTime: 0,
  });

/**
 * 회원 이용 제한 화면의 제한 정보. 실패해도 앱으로 돌아오면(포커스) 다시 받음(기능명세서 1.6.1)
 * 서버가 「제한 중이 아님」(null)이라고 하면 같은 조회 안에서 세션 확인을 다시 읽어 가드가 도착지로 보내게 함
 * 다시 읽기가 실패하거나 세션 확인이 여전히 제한이라고 하면 `releaseCheckFailed`(화면은 실패와 같게 다룸). 다음에 제한 정보를 다시 받으면(다시 시도 포함) 또 시도
 */
export function useMySuspension() {
  const { data, isPending, isError, isFetching, refetch } = useQuery(suspensionQueryOptions());
  // useQuery의 data를 바로 비교하면 typecheck에서 표시 값이 빠지지 않아, 이름 붙인 union 변수로 받은 뒤 좁힘
  const result: SuspensionQueryData | undefined = data;
  return {
    data: result === RELEASE_CHECK_FAILED ? null : result,
    isPending,
    isError,
    isFetching,
    refetch,
    releaseCheckFailed: result === RELEASE_CHECK_FAILED,
  };
}
