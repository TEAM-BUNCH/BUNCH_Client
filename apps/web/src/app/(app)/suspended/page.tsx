import type { Metadata } from 'next';
import { SuspensionScreen } from '@/features/auth/components';
import { SUSPENDED_PATH } from '@/features/auth/constants/paths';
import { SUSPENSION_MESSAGES } from '@/features/auth/constants/suspension';

// 내 계정 상태 화면이라 검색에서 제외
export const metadata: Metadata = {
  title: SUSPENSION_MESSAGES.fallbackTitle,
  robots: { index: false },
};

/** 회원 이용 제한(기능명세서 1.6.1). 접근은 `AuthGate`가 이용 제한된 회원만 들임 */
export default function SuspendedPage() {
  return (
    <div
      data-ssgoi-transition={SUSPENDED_PATH}
      className="bg-surface-primary flex h-full min-h-0 flex-1 flex-col"
    >
      <SuspensionScreen />
    </div>
  );
}
