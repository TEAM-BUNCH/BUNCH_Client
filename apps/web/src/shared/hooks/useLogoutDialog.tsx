'use client';

import { PendingConfirmDialog } from '@/shared/components/overlay/PendingConfirmDialog';
import { COMMON_MESSAGES } from '@/shared/constants/messages';
import { useScreenOverlay } from '@/shared/hooks/overlay/useScreenOverlay';
import { useLogoutMutation } from '@/shared/query/logout';

/**
 * 로그아웃 확인 창(7.5.2). 마이페이지와 회원 이용 제한 화면이 함께 씀
 * 「로그아웃」을 누르면 요청하고, 요청 중에는 닫히지 않음. 실패하면 창을 닫고 공통 실패 토스트
 */
export function useLogoutDialog() {
  const openOverlay = useScreenOverlay();
  const logout = useLogoutMutation();
  return () =>
    openOverlay((rootProps) => (
      <PendingConfirmDialog
        {...rootProps}
        title={COMMON_MESSAGES.logoutTitle}
        cancelLabel={COMMON_MESSAGES.logoutCancel}
        confirmLabel={COMMON_MESSAGES.logoutConfirm}
        run={(close) => logout.mutate(undefined, { onError: close })}
      />
    ));
}
