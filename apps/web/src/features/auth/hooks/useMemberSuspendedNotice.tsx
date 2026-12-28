'use client';

import { Dialog } from '@app/design-system';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { coverContextSwitch, nativeShellTab } from '@/shared/bridge/client';
import { memberSuspension } from '@/shared/lib/memberSuspension';
import type { SessionState } from '../lib/accessPolicy';
import { SUSPENDED_PATH } from '../constants/paths';
import { SUSPENSION_MESSAGES } from '../constants/suspension';
import { useMarkSessionSuspended } from '../queries/session';

const notNotifiedOnServer = () => false;
const ignoreClose = () => {};

/**
 * 앱을 쓰는 중 이용 제한(403 `USER_008`)으로 거절되면 띄우는 닫히지 않는 안내 창. 흐름은 `SuspensionScreen.spec.md`의 「앱을 쓰는 중 제한」
 * iOS 탭 화면은 이용 제한 화면에 닿으면 쉘이 탭 화면을 끝내(`TAB_EXIT_PATHS`) 웹 전환이 보이지 않아, 「확인」 뒤 쉘이 먼저 덮게 하고 옮김
 * `holdNavigation`: 안내 중이거나 「확인」 뒤 덮기·세션 변경을 마치기 전(가드가 옮기지 않음). `leaveTo`: 「확인」 뒤 가드가 허용하는 화면이어도 보낼 곳
 */
export function useMemberSuspendedNotice(session: SessionState | undefined, pathname: string) {
  const markSuspended = useMarkSessionSuspended();
  const notified = useSyncExternalStore(
    memberSuspension.subscribe,
    memberSuspension.isNotified,
    notNotifiedOnServer,
  );
  // 이번 방문에서 회원 화면을 쓰던 중인지. 안내를 마치고 세션이 이용 제한이 되면 지워 이용 제한 화면들에서 받은 거절에는 다시 띄우지 않음
  // 세션 확인이 먼저 제한으로 바뀐 경우는 안내를 띄운 동안 남겨 둠
  const [sawMember, setSawMember] = useState(false);
  if (session?.kind === 'member' && !sawMember) setSawMember(true);
  if (session?.kind === 'suspended' && sawMember && !notified) setSawMember(false);
  // 세션이 끝나(비로그인) 로그인 화면으로 가면 지움(다시 로그인한 직후의 거절에 띄우지 않게)
  if (session?.kind === 'anonymous' && sawMember) setSawMember(false);
  useEffect(() => {
    memberSuspension.setNoticeEnabled(sawMember);
    return () => memberSuspension.setNoticeEnabled(false);
  }, [sawMember]);
  // 「확인」 뒤 이용 제한 화면에 닿을 때까지
  const [leaving, setLeaving] = useState(false);
  if (leaving && pathname === SUSPENDED_PATH) setLeaving(false);
  // 「확인」 뒤 덮기를 기다리는 사이 세션이 끝나 로그인 화면으로 가면 지움(다시 로그인한 뒤 허용 화면에서 끌려가지 않게)
  if (leaving && session?.kind === 'anonymous') setLeaving(false);

  // 「확인」을 누른 뒤 덮기·세션 변경을 마칠 때까지(버튼 잠금). 신호는 그 뒤에 지워 그사이 다시 거절돼도 안내가 또 열리지 않음
  const [confirming, setConfirming] = useState(false);
  const confirmingRef = useRef(false);
  // 창은 덮개가 잡힌 뒤에 닫음(먼저 닫으면 덮이기 전 뒤 화면이 잠깐 비침)
  const [closed, setClosed] = useState(false);
  const noticePending = notified && sawMember;
  const open = noticePending && !closed;
  // 쓰던 중이 아닌 거절은 지움(상태가 정해진 뒤에만. 모르는 동안은 회원으로 확인되면 띄우도록 둠)
  const stale = notified && !sawMember && session !== undefined && session.kind !== 'member';
  useEffect(() => {
    if (stale) memberSuspension.clear();
  }, [stale]);

  // 「확인」 뒤에는 이용 제한에도 열리는 화면(탈퇴 안내·약관 원문)이어도 이용 제한 화면으로 보냄. 세션이 바뀐 뒤에만(그 전은 가드가 회원으로 되돌림)
  const leaveTo =
    leaving && session?.kind === 'suspended' && pathname !== SUSPENDED_PATH ? SUSPENDED_PATH : null;

  const confirm = async () => {
    if (confirmingRef.current) return;
    confirmingRef.current = true;
    setConfirming(true);
    setLeaving(true);
    // 탭 화면 WebView만 덮음(첫 화면에서 덮으면 화면 맥락이 바뀌지 않아 걷을 신호가 없음)
    if (nativeShellTab() !== null) await coverContextSwitch();
    setClosed(true);
    await markSuspended();
    memberSuspension.clear();
    confirmingRef.current = false;
    setConfirming(false);
    setClosed(false);
  };

  const notice = (
    <Dialog.Root open={open} onOpenChange={ignoreClose}>
      {/* 열려 있던 시트·대화상자(z-40)보다 위 */}
      <Dialog.Content className="z-50" backdropClassName="z-50">
        <Dialog.Title>{SUSPENSION_MESSAGES.noticeTitle}</Dialog.Title>
        <Dialog.Description>{SUSPENSION_MESSAGES.noticeDescription}</Dialog.Description>
        <Dialog.Footer>
          <Dialog.Confirm disabled={confirming} onClick={() => void confirm()}>
            {SUSPENSION_MESSAGES.noticeConfirm}
          </Dialog.Confirm>
        </Dialog.Footer>
      </Dialog.Content>
    </Dialog.Root>
  );

  return { holdNavigation: noticePending || confirming, leaveTo, notice };
}
