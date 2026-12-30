'use client';

import { Dialog } from '@app/design-system';
import { useScreenOverlay } from '@/shared/hooks/overlay/useScreenOverlay';
import { BUNCH_HOME_MESSAGES } from '../constants/messages';

export type SuspensionChoice = 'confirm' | 'leave' | 'contact';

type SuspensionDialogContent = { title: string; description: string };

/**
 * 번치 이용 제한 Dialog(5.2.5·5.2.6 공통, Figma Text Link 변형)를 여는 함수
 * `onClosed`: 창이 겹치지 않게 다 닫힌 뒤 누른 버튼으로 부름. 「확인」은 닫기 버튼이라 Esc로 닫아도 `confirm`
 */
export function useSuspensionDialog() {
  const openOverlay = useScreenOverlay();
  const open = (
    { title, description }: SuspensionDialogContent,
    onClosed: (_choice: SuspensionChoice) => void,
  ) => {
    let choice: SuspensionChoice = 'confirm';
    return openOverlay(
      (rootProps, close) => (
        <Dialog.Root {...rootProps}>
          <Dialog.Content>
            <Dialog.Title>{title}</Dialog.Title>
            <Dialog.Description>{description}</Dialog.Description>
            <Dialog.Footer className="pb-s5">
              <Dialog.Confirm
                variant="secondary"
                onClick={() => {
                  choice = 'leave';
                  close();
                }}
              >
                {BUNCH_HOME_MESSAGES.suspendedLeave}
              </Dialog.Confirm>
              <Dialog.Cancel variant="primary">
                {BUNCH_HOME_MESSAGES.suspendedConfirm}
              </Dialog.Cancel>
            </Dialog.Footer>
            <Dialog.Link
              onClick={() => {
                choice = 'contact';
                close();
              }}
            >
              {BUNCH_HOME_MESSAGES.suspendedContact}
            </Dialog.Link>
          </Dialog.Content>
        </Dialog.Root>
      ),
      () => onClosed(choice),
    );
  };
  return Object.assign(open, { closeAll: openOverlay.closeAll });
}
