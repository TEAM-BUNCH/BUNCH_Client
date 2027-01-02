'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { usePreservedCallback } from 'react-simplikit';
import { replaceTabPath } from '@/shared/bridge/client';
import { useBackOr } from '@/shared/hooks/useBackOr';
import { toastAfterNavigation } from '@/shared/lib/navigation/toastAfterNavigation';
import { BUNCH_HOME_MESSAGES } from '../../constants/messages';
import { BUNCH_HOME_PATHS } from '../../constants/paths';
import { useMyBunchMemberships } from '../../hooks/useMyBunchMemberships';
import { BunchHomeError } from '../home/BunchHomeError';
import { BunchDeleteScreen } from './BunchDeleteScreen';

/**
 * `/bunch/menu/delete`(안내)·`/bunch/menu/delete/confirm`(문구 입력) 메인 관리자의 번치 삭제
 * 대상 번치는 안내에서 정해 확인 화면 주소(`?bunch=`)로 넘김. 지금 번치와 다르면(그사이 전환·삭제 뒤 앞으로 가기) 안내로
 * `fromSwitcher`: 이용 제한 안내에서 온 번치(`targetId`). 뒤로 가면 시트 없이 들어온 화면으로, 삭제해도 들어온 화면으로(5.2.5). 지금 번치였으면 삭제한 뒤 번치 탭으로(5.2.6)
 */
export function BunchDelete({
  step,
  targetId,
  fromSwitcher = false,
}: {
  step: 'info' | 'confirm';
  /** 삭제 대상 번치 ID */
  targetId?: string | undefined;
  fromSwitcher?: boolean | undefined;
}) {
  const router = useRouter();
  const backOr = useBackOr();
  const target = fromSwitcher ? targetId : undefined;
  // 삭제하는 동안에는 삭제한 번치가 고정돼, 화면이 빠질 때까지 다음 번치가 아니라 그 번치를 그림
  const {
    bunchId,
    bunchName,
    managed,
    targetUnavailable,
    targetIsCurrent,
    failed,
    retry,
    depart,
    departPending,
  } = useMyBunchMemberships(target);
  const isOwner = managed?.myRole === 'owner';
  // 처리 중에는 대상 번치가 고정돼 어긋나지 않음
  const mismatch =
    !fromSwitcher && step === 'confirm' && bunchId !== undefined && bunchId !== targetId;
  // 화면설계서 2번: 나를 맨 앞에 「(나)」로
  const memberNames = [...(managed?.members ?? [])]
    .sort((a, b) => Number(Boolean(b.isMe)) - Number(Boolean(a.isMe)))
    .map((member) => (member.isMe ? `${member.name}(나)` : member.name));

  const back = () => {
    if (step === 'confirm')
      backOr(target ? BUNCH_HOME_PATHS.deleteOf(target) : BUNCH_HOME_PATHS.delete);
    else backOr(fromSwitcher ? BUNCH_HOME_PATHS.home : BUNCH_HOME_PATHS.menu);
  };
  const notOwner = managed !== undefined && !isOwner;
  // 이용 제한된 번치는 혼자일 때만 삭제(5.9.1)
  const notAlone = fromSwitcher && managed !== undefined && managed.members.length > 1;
  const leaveScreen = usePreservedCallback(() => {
    if (mismatch) router.replace(BUNCH_HOME_PATHS.delete);
    else if (fromSwitcher) backOr(BUNCH_HOME_PATHS.home);
    else router.replace(BUNCH_HOME_PATHS.menu);
  });
  useEffect(() => {
    if (mismatch || notOwner || notAlone || targetUnavailable) leaveScreen();
  }, [mismatch, notOwner, notAlone, targetUnavailable, leaveScreen]);

  if (failed) return <BunchHomeError onRetry={retry} onBack={back} />;

  return (
    <BunchDeleteScreen
      step={step}
      deleting={departPending}
      bunchName={
        managed && isOwner && !mismatch && !notAlone && !targetUnavailable ? bunchName : undefined
      }
      memberNames={memberNames}
      onBack={back}
      onNext={() => {
        if (bunchId !== undefined)
          router.push(BUNCH_HOME_PATHS.deleteConfirmOf(bunchId, { fromSwitcher }));
      }}
      onDelete={() => {
        // 대상이 어긋난 확인 화면에서는 보내지 않음(안내로 돌아가는 중)
        if (mismatch) return;
        depart({ kind: 'delete', confirmation: BUNCH_HOME_MESSAGES.deleteConfirmPhrase }, () => {
          const message = bunchName && BUNCH_HOME_MESSAGES.deleted(bunchName);
          if (targetIsCurrent) {
            replaceTabPath(BUNCH_HOME_PATHS.home, (path) => router.replace(path), {
              toast: message,
            });
            return;
          }
          // 들어온 길을 되돌아가 삭제한 번치 화면을 뒤로 가기 대상에서 뺌(메뉴에서 세 칸, 시트에서 두 칸). 기록이 모자라면 replace
          const steps = fromSwitcher ? 2 : 3;
          if (window.history.length > steps) window.history.go(-steps);
          else router.replace(BUNCH_HOME_PATHS.home);
          if (message) toastAfterNavigation(message);
        });
      }}
    />
  );
}
