'use client';

import { ConfirmDialog, Dialog } from '@app/design-system';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { notifyAppReady, updateCheckGate, whenAppReadySent } from '@/shared/bridge/appReady';
import { isNativeShell, nativeShellTab } from '@/shared/bridge/client';
import { APP_STORE_URL } from '@/shared/constants/site';
import { readAppVersion } from '../api/appVersion';
import { isUpdateAvailable, isUpdateRequired, LATEST_APP_VERSION } from '../lib/appVersionPolicy';
import { appUpdateRequiredQueryOptions } from '../queries/appUpdate';

// 2026-11-26 확정 문구
const MESSAGES = {
  title: '업데이트가 필요해요',
  description: '새 버전으로 업데이트해야 BUNCH를 계속 쓸 수 있어요.',
  confirm: '업데이트',
};
// 2026-12-20 확정 문구(#849)
const OPTIONAL_MESSAGES = {
  title: 'BUNCH의 새 업데이트가 있어요',
  description: '지금 업데이트하고 새로워진 BUNCH를 만나 보세요.',
  cancel: '나중에',
};

// 안내를 띄운 최신 버전. 같은 버전으로는 다시 띄우지 않음(저장소를 못 쓰면 앱을 열 때마다 안내)
const SUGGESTED_KEY = 'bunch:app-update-suggested';
const wasSuggested = () => {
  try {
    return window.localStorage.getItem(SUGGESTED_KEY) === LATEST_APP_VERSION;
  } catch {
    return false;
  }
};
const saveSuggested = () => {
  try {
    window.localStorage.setItem(SUGGESTED_KEY, LATEST_APP_VERSION);
  } catch {
    // 저장하지 못해도 이번 실행에서는 한 번만 뜸
  }
};
const openAppStore = () => window.location.assign(APP_STORE_URL);

// 닫기 없음: ESC·바깥 누르기의 닫기 요청을 무시
const ignoreClose = () => {};
// 앱 시작 때 스플래시를 붙잡아 두는 최대 시간(쉘 버전 확인 시간 초과 2초보다 조금 길게). 넘기면 막지 않고 진행
export const UPDATE_CHECK_WAIT_MS = 2500;

/**
 * 최소 버전보다 낮은 앱이면 닫을 수 없는 업데이트 모달(#577). 앱 시작 때는 서버 없이 쉘 버전으로 바로 판정(#637)
 * 최신 버전보다만 낮으면 스플래시를 걷는 WebView에서 한 번 닫을 수 있는 안내(#849). 기준은 docs/workflows/mobile-release-build.md
 */
export function AppUpdateDialog() {
  // 첫 화면 준비 신호(AuthGate)보다 먼저 확인 시작을 알림(그 신호의 effect는 이 렌더 뒤에 돎)
  useState(() => {
    if (isNativeShell()) updateCheckGate.begin();
  });
  // 시작 판정: 쉘 버전(기기 안 메시지 한 번, 이전 쉘은 바로)과 지금 웹 코드의 최소 버전. 실패하면 막지 않음
  const [requiredAtStart, setRequiredAtStart] = useState<boolean>();
  const [available, setAvailable] = useState(false);
  const [suggested, setSuggested] = useState(false);
  useEffect(() => {
    if (!isNativeShell()) {
      updateCheckGate.done();
      return;
    }
    let active = true;
    // 대기는 판정이 화면에 반영된 뒤 아래 effect에서 풂(덮개가 그려지기 전에 AuthGate가 스플래시를 걷지 않게)
    const decide = (required: boolean) => {
      if (active) setRequiredAtStart(required);
    };
    void readAppVersion().then(
      (app) => {
        const required = isUpdateRequired(app);
        decide(required);
        if (active && !required && isUpdateAvailable(app, LATEST_APP_VERSION)) setAvailable(true);
      },
      () => decide(false),
    );
    // 쉘이 답하지 않아도 스플래시를 붙잡아 두지 않음
    const timer = setTimeout(updateCheckGate.done, UPDATE_CHECK_WAIT_MS);
    return () => {
      active = false;
      // 사라질 때 대기를 풀지 않음: 개발 StrictMode의 정리·다시 마운트에서 판정 전에 풀리고, 운영에서는 AuthGate도 함께 사라짐
      clearTimeout(timer);
    };
  }, []);
  useEffect(() => {
    if (requiredAtStart !== undefined) updateCheckGate.done();
  }, [requiredAtStart]);
  // 스플래시를 걷은 WebView만 띄움(미리 그려진 숨은 탭은 신호를 보내지 않음). 탭 화면은 띄우는 순간 이 버전을 기록
  // 첫 화면은 탭 화면으로 넘어가며 버려질 수 있어 「나중에」·「업데이트」를 누를 때 기록
  useEffect(() => {
    if (!available) return;
    return whenAppReadySent(() => {
      if (wasSuggested()) return;
      if (nativeShellTab() !== null) saveSuggested();
      setSuggested(true);
    });
  }, [available]);
  const [mountedAt] = useState(() => Date.now());
  const { data: requiredByServer, dataUpdatedAt } = useQuery({
    ...appUpdateRequiredQueryOptions(),
    enabled: isNativeShell(),
  });
  // 연 뒤 성공한 서버 답만 따름(최소 버전을 내린 배포도 풀리게). 실패한 재조회는 캐시된 이전 답으로 풀지 않고 시작 판정 유지
  const answeredAfterMount = requiredByServer !== undefined && dataUpdatedAt >= mountedAt;
  const updateRequired = answeredAfterMount
    ? requiredByServer
    : requiredAtStart === true || requiredByServer === true;
  // 업데이트가 필요하면 화면 내용을 기다리지 않고 스플래시를 걷음(숨어 있으면 보이게 될 때)
  useEffect(() => {
    if (!updateRequired) return;
    const send = () => {
      if (notifyAppReady()) document.removeEventListener('visibilitychange', send);
    };
    send();
    document.addEventListener('visibilitychange', send);
    return () => document.removeEventListener('visibilitychange', send);
  }, [updateRequired]);
  // 앱의 다른 덮개(로딩·시트·대화상자·자르기·겹쳐 뜬 화면 z-40)보다 위에 그려 「업데이트」를 늘 누를 수 있게 함
  return (
    <>
      {/* 뒤 화면(인트로 등)이 비치지 않게 불투명하게 덮음. 대화상자(z-50) 바로 아래 */}
      {updateRequired ? (
        <div aria-hidden className="bg-surface-primary fixed inset-0 z-49" />
      ) : null}
      <Dialog.Root open={updateRequired} onOpenChange={ignoreClose}>
        <Dialog.Content className="z-50" backdropClassName="z-50">
          <Dialog.Title>{MESSAGES.title}</Dialog.Title>
          <Dialog.Description>{MESSAGES.description}</Dialog.Description>
          <Dialog.Footer>
            <Dialog.Confirm onClick={openAppStore}>{MESSAGES.confirm}</Dialog.Confirm>
          </Dialog.Footer>
        </Dialog.Content>
      </Dialog.Root>
      {/* 「나중에」·ESC로 닫음(바깥 누르기는 닫지 않음). 「업데이트」는 열어 둔 채 이동 */}
      <ConfirmDialog
        open={suggested && !updateRequired}
        onOpenChange={setSuggested}
        onCancel={saveSuggested}
        title={OPTIONAL_MESSAGES.title}
        description={OPTIONAL_MESSAGES.description}
        cancelLabel={OPTIONAL_MESSAGES.cancel}
        confirmLabel={MESSAGES.confirm}
        onConfirm={() => {
          saveSuggested();
          openAppStore();
        }}
      />
    </>
  );
}
