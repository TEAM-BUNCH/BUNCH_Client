'use client';

import { toast } from '@app/design-system';
import { useRouter } from 'next/navigation';
import { type ReactNode, useRef } from 'react';
import { LATE_OVERLAY_MS, PageLoading } from '@/shared/components/loading/PageLoading';
import { BUNCH_HOME_MESSAGES } from '../../constants/messages';
import { BUNCH_HOME_PATHS } from '../../constants/paths';
import { useCurrentBunchSuspension } from '../../hooks/useCurrentBunchSuspension';
import { NoBunchScreen } from './NoBunchScreen';

/**
 * 피드·사진함·번치 탭을 감싸 지금 번치의 이용 제한을 안내(5.2.6)하고, 이용할 수 있는 번치가 없으면 탭 내용 대신 5.2.7 화면을 보임
 * `outsideTabs`: 탭 막대가 없는 화면(번치 검색). 5.2.7 화면을 여기에 그리지 않고 번치 탭으로 보냄
 */
export function CurrentBunchGate({
  outsideTabs = false,
  children,
}: {
  outsideTabs?: boolean | undefined;
  children: ReactNode;
}) {
  const router = useRouter();
  const screenRef = useRef<HTMLDivElement>(null);
  const { noAvailable, processing, busy, holdNativeUi, atBunchLimit } = useCurrentBunchSuspension(
    screenRef,
    { outsideTabs },
  );
  const startBunch = (path: string) =>
    atBunchLimit ? toast(BUNCH_HOME_MESSAGES.bunchLimit) : router.push(path);

  return (
    <>
      <div ref={screenRef} className="contents">
        {noAvailable && !outsideTabs ? (
          <NoBunchScreen
            reason="suspended"
            focusTitle={!busy}
            onCreateBunch={() => startBunch(BUNCH_HOME_PATHS.createBunch)}
            onJoinBunch={() => startBunch(BUNCH_HOME_PATHS.joinBunch)}
          />
        ) : (
          children
        )}
      </div>
      {/* 안내가 닫히고 화면이 바뀌기 전까지 iOS 네이티브 「+」가 잠깐 다시 뜨지 않게 모달이 열린 것으로 둠(useModalOpen) */}
      {holdNativeUi ? <span hidden data-screen-overlay="" /> : null}
      <p role="status" className="sr-only">
        {processing ? BUNCH_HOME_MESSAGES.suspendedProcessing : ''}
      </p>
      {processing ? <PageLoading delayMs={LATE_OVERLAY_MS} blockWhileDelayed /> : null}
    </>
  );
}
