'use client';

import { ConfirmDialog, toast } from '@app/design-system';
import { COMMON_MESSAGES } from '@/shared/constants/messages';
import { useScreenOverlay } from '@/shared/hooks/overlay/useScreenOverlay';
import { openExternal } from '@/shared/lib/navigation/openExternal';

/**
 * 문의하기 확인 창(7.5.1). 마이페이지와 번치 이용 제한 안내가 함께 씀
 * `onClosed`: 창이 다 닫힌 뒤 호출(이용 제한 안내를 다시 띄울 때)
 */
export function useContactDialog() {
  const openOverlay = useScreenOverlay();
  return (contactUrl: string | undefined, onClosed?: () => void) =>
    openOverlay(
      (rootProps, close) => (
        <ConfirmDialog
          {...rootProps}
          title={COMMON_MESSAGES.contactTitle}
          description={COMMON_MESSAGES.contactDescription}
          cancelLabel={COMMON_MESSAGES.contactCancel}
          confirmLabel={COMMON_MESSAGES.contactConfirm}
          confirmDisabled={!contactUrl}
          onConfirm={() => {
            close();
            if (contactUrl && !openExternal(contactUrl)) toast(COMMON_MESSAGES.temporaryFailure);
          }}
        />
      ),
      onClosed,
    );
}
