import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { useBackOr } from '@/shared/hooks/useBackOr';
import { useMountedRef } from '@/shared/hooks/useMountedRef';
import { toastAfterNavigation } from '@/shared/lib/navigation/toastAfterNavigation';
import type { BlockAccess } from './useBlockRelation';
import { BUNCH_HOME_MESSAGES } from '../constants/messages';
import { BUNCH_HOME_PATHS } from '../constants/paths';
import {
  isBlockedBunchError,
  isDeletedBunchContentError,
  isDeletedBunchError,
} from '../model/otherBunch';
import { useResetOtherBunchHome } from '../queries/otherBunch';

// 뒤로 가도 주소가 그대로면 돌아갈 기록이 없다고 보는 시간
const BACK_TIMEOUT_MS = 500;

/** 내용 응답 등으로 먼저 안 차단·삭제(그 명의에만 적용). settled는 홈을 새로 받기까지 끝남 */
type Found = { viewerId: string | null | undefined; blocked: boolean; settled: boolean };

/**
 * 다른 번치 화면(프로필·팔로워와 팔로잉·멤버)이 차단·삭제된 번치인지. 그 번치 홈과 내용(번들·목록) 응답으로 판단
 * 삭제면 「삭제된 번치예요.」를 예약하고 이전 화면으로 보냄(기능명세 5.10.1 예외 처리, 한 번만)
 */
export function useUnavailableBunch({
  bunchId,
  viewerId,
  access,
  home,
  contentErrors,
  blocked: blockedHere = false,
}: {
  bunchId: string;
  /** 지금 내 번치(명의). 받기 전 undefined, 없으면 null */
  viewerId: string | null | undefined;
  access: BlockAccess;
  home: { data: unknown; error: unknown };
  /** 지금 볼 수 있는 내용 요청의 오류(홈을 받은 뒤 차단·삭제됐으면 여기서 먼저 알게 됨) */
  contentErrors: readonly unknown[];
  /** 화면이 따로 아는 차단(방금 차단함 등) */
  blocked?: boolean;
}) {
  const router = useRouter();
  const backOr = useBackOr();
  const mounted = useMountedRef();
  const homeLoaded = home.data !== undefined;
  const homeDeleted = isDeletedBunchError(home.error);
  const seenBlocked = isBlockedBunchError(home.error) || contentErrors.some(isBlockedBunchError);
  const seenDeleted = homeDeleted || contentErrors.some(isDeletedBunchContentError);

  // 받아 둔 홈이 있는데 차단·삭제를 알았으면 비우고 새로 받음(명의마다 한 번). 그동안의 판단은 found로 유지
  const outdated = homeLoaded && !homeDeleted && (seenBlocked || seenDeleted);
  const [found, setFound] = useState<Found | null>(null);
  const handledViewer = useRef<string | null | undefined>(undefined);
  const resetHome = useResetOtherBunchHome();
  useEffect(() => {
    if (!outdated || handledViewer.current === viewerId) return;
    handledViewer.current = viewerId;
    const next = { viewerId, blocked: seenBlocked };
    setFound({ ...next, settled: false });
    void resetHome(bunchId, viewerId).finally(() => setFound({ ...next, settled: true }));
  }, [outdated, seenBlocked, resetHome, bunchId, viewerId]);
  const current = found?.viewerId === viewerId ? found : null;
  // 새 홈을 받으면 그 응답이 기준(차단이 풀렸으면 다시 보임)
  const kept = homeLoaded ? null : current;

  const blocked = access === 'blocked' || blockedHere || seenBlocked || kept?.blocked === true;
  // 내가 차단한 번치는 접근 제한이 앞서, 차단 여부를 확인한 뒤(visible)에만 떠남
  const gone = !blocked && (seenDeleted || kept !== null);

  const leaving = gone && access === 'visible' && (homeDeleted || current?.settled === true);
  const left = useRef(false);
  useEffect(() => {
    if (!leaving || left.current) return;
    left.current = true;
    const from = window.location.pathname;
    toastAfterNavigation(BUNCH_HOME_MESSAGES.bunchDeleted);
    backOr(BUNCH_HOME_PATHS.feed);
    // 앞으로 가기 기록만 남은 첫 화면이면 뒤로 가기가 아무 일도 하지 않아 피드로 보냄
    setTimeout(() => {
      if (mounted.current && window.location.pathname === from) {
        router.replace(BUNCH_HOME_PATHS.feed);
      }
    }, BACK_TIMEOUT_MS);
  }, [leaving, backOr, mounted, router]);

  return {
    /** 접근 제한 화면 */
    blocked,
    /** 삭제됨: 차단 여부를 확인하고 이전 화면으로 보내는 동안 로딩 */
    gone,
  };
}
