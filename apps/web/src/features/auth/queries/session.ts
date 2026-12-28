import { isApiError } from '@app/api-core';
import { type QueryClient, queryOptions, useQueryClient } from '@tanstack/react-query';
import { isMemberSuspendedError } from '@/shared/lib/memberSuspension';
import { readPendingInvitation } from '@/shared/lib/pendingInvitation';
import { sharedKeys } from '@/shared/query/keys';
import { DEFAULT_STALE_TIME } from '@/shared/query/queryClient';
import { type OnboardingState, getOnboarding, readOnboarding } from '../api/onboarding';
import { SUSPENDED_PATH } from '../constants/paths';
import { takeEarlySession } from '../lib/earlySession';
import { type PostLoginDestinations, resolvePostLoginPath } from '../lib/postLoginPath';

/** 이용 제한된 회원(세션 확인이 403 `USER_008`). 로그인은 유지하고 이용 제한 화면만 보여 줌(기능명세서 1.6.1) */
export const SUSPENDED_SESSION = { suspended: true } as const;

/** 세션 query 데이터: 가입 상태, 이용 제한(`SUSPENDED_SESSION`), 비로그인(`null`) */
export type SessionData = OnboardingState | typeof SUSPENDED_SESSION | null;

/** 가입 상태를 읽은 회원인지(이용 제한·비로그인·아직 모름 제외) */
export const isOnboardingSession = (data: SessionData | undefined): data is OnboardingState =>
  data != null && !('suspended' in data);

/**
 * 로그인·가입 상태(서버의 `GET /members/me/onboarding`). 접근 제어(`AuthGate`)와 로그인 뒤 이동이 같은 값을 씀. 비로그인(401)은 `null`
 * 이용 제한된 회원은 서버가 이 요청도 403 `USER_008`로 거절해 `SUSPENDED_SESSION`으로 둠(로그아웃시키지 않음)
 * 401을 오류가 아닌 데이터로 두는 이유: 데이터가 없는 query는 다시 읽을 때(탭 복귀 등) 오류를 지우고 로딩으로 돌아가 비로그인 화면이 로딩으로 바뀌었다가 처음부터 다시 그려짐
 * 상태가 바뀌는 동작(로그인·약관 저장·가입 완료)은 이동 전에 이 key를 새 상태로 맞춰야 가드가 옛 상태로 막지 않음(약관 저장은 캐시를 바로 바꾸고, 그 밖은 무효화하고 기다림)
 */
export const sessionQueryOptions = () =>
  queryOptions<SessionData>({
    queryKey: sharedKeys.session(),
    queryFn: async ({ signal }) => {
      // 첫 문서가 먼저 받은 200 응답이 있으면 그것으로(#658). 401·오류(null)는 아래에서 다시 요청해 재발급 흐름을 탐
      const early = await takeEarlySession(signal);
      if (early != null) return readOnboarding(early);
      try {
        return await getOnboarding(signal);
      } catch (error) {
        if (isApiError(error) && error.status === 401) return null;
        if (isMemberSuspendedError(error)) return SUSPENDED_SESSION;
        throw error;
      }
    },
    // 비로그인은 바로 낡은 값으로 둬 탭 복귀 때 다른 탭의 로그인을 곧바로 반영(다시 읽어도 로딩으로 바뀌지 않음)
    // 이용 제한도 앱으로 돌아올 때마다 다시 확인해 제한이 풀렸으면 도착지로 보냄(기능명세서 1.6.1)
    staleTime: ({ state }) =>
      state.data === null || (state.data !== undefined && !isOnboardingSession(state.data))
        ? 0
        : DEFAULT_STALE_TIME,
  });

// 세션을 이용 제한으로 둠(로그인 직후 이용 제한·쓰는 중 받은 안내의 「확인」이 함께 씀)
const setSuspendedSession = (queryClient: QueryClient) =>
  queryClient.setQueryData<SessionData>(sharedKeys.session(), SUSPENDED_SESSION);

/** 로그인 직후 이동 방법. 가입 완료 사용자는 로그인 화면이 기록에 남지 않게 `replace`, 가입 중은 약관의 뒤로가기가 로그인으로 돌아오도록 `push` */
export type PostLoginNavigation = { path: string; replace: boolean };

/**
 * 로그인 직후 도착 화면을 정하는 함수. 서버의 가입 상태를 새로 읽어 세션 캐시에 채움
 * 이용 제한된 회원은 이용 제한 화면으로(기록에 남지 않게 `replace`, 기능명세서 1.2.7 예외 처리)
 * 그래서 도착한 화면의 `AuthGate`가 이전 계정이나 로그인 전 상태가 아닌 방금 읽은 상태로 판단함
 * 가드가 같은 key를 보고 있으므로 `fetchQuery`를 쓰지 않음(데이터 없는 key를 다시 읽으면 가드가 로딩으로 바뀌어 로그인 화면이 사라짐). 읽지 못하면 던짐
 */
export function usePostLoginPath(destinations: PostLoginDestinations) {
  const queryClient = useQueryClient();
  return async (): Promise<PostLoginNavigation> => {
    let onboarding: OnboardingState;
    try {
      onboarding = await getOnboarding();
    } catch (error) {
      if (!isMemberSuspendedError(error)) throw error;
      setSuspendedSession(queryClient);
      return { path: SUSPENDED_PATH, replace: true };
    }
    queryClient.setQueryData<SessionData>(sharedKeys.session(), onboarding);
    return {
      // 초대 링크로 들어와 로그인한 사용자는 도착지가 초대 확인(보관된 초대가 있을 때)
      path: resolvePostLoginPath(onboarding, destinations, readPendingInvitation() !== null),
      replace: onboarding.signupStatus === 'COMPLETED',
    };
  };
}

/** 세션을 이용 제한으로 바꾸는 함수. 앱을 쓰는 중 받은 이용 제한 안내에서 「확인」을 누르면 `AuthGate`가 이용 제한 화면으로 보냄(기능명세서 1.6.1) */
export function useMarkSessionSuspended() {
  const queryClient = useQueryClient();
  return async () => {
    // 제한 전에 시작한 세션 다시 읽기가 늦게 와 이용 제한을 덮지 않게 먼저 끊음(약관 저장과 같음)
    await queryClient.cancelQueries({ queryKey: sharedKeys.session(), exact: true });
    // 그사이(쉘 덮기를 기다리는 동안) 세션이 끝나 비로그인(null)이 됐으면 덮지 않음(로그인 화면으로 가게)
    if (queryClient.getQueryData<SessionData>(sharedKeys.session()) === null) return;
    setSuspendedSession(queryClient);
  };
}
