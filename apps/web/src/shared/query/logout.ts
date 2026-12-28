import { useMutation } from '@tanstack/react-query';
import { logout } from '@/shared/api/logout';
import { coverContextSwitch, nativeShellTab } from '@/shared/bridge/client';
import { COMMON_MESSAGES } from '@/shared/constants/messages';
import { APP_PATHS } from '@/shared/constants/paths';
import { reloadTo } from '@/shared/lib/navigation/reloadTo';
import { clearPersistedQueryStorage } from './persistence';

/**
 * 로그아웃(기능명세서 7.5.2). MY와 회원 이용 제한 화면이 함께 씀. 실패 토스트는 공통 처리(meta.errorMessage)
 * 성공하면 로그인 화면을 새로 엶(메모리의 사용자 데이터까지 비움). 요청 중 화면이 사라져도 실행되도록 mutate가 아닌 여기서 처리
 */
export const useLogoutMutation = () =>
  useMutation({
    mutationFn: logout,
    meta: { errorMessage: COMMON_MESSAGES.temporaryFailure },
    // 이 기기에 남은 사용자 데이터 저장본을 지우고 로그인 화면을 새로 엶(앱은 지금 화면을 덮은 채 바꾸고 로그인을 다 그리면 걷음, #611)
    // 탭 화면에서만 덮음. 이용 제한 화면은 첫 화면 WebView라 덮으면 화면 맥락이 바뀌지 않아 걷을 신호가 없음(6초 상한까지 남음)
    onSuccess: () => {
      clearPersistedQueryStorage();
      const cover = nativeShellTab() !== null ? coverContextSwitch() : Promise.resolve();
      void cover.then(() => reloadTo(APP_PATHS.login));
    },
  });
