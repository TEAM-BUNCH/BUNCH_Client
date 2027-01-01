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
import { useRefreshOtherBunchHome } from '../queries/otherBunch';

// 뒤로 가도 주소가 그대로면 돌아갈 기록이 없다고 보는 시간
const BACK_TIMEOUT_MS = 500;

/**
 * 다른 번치 화면(프로필·팔로워와 팔로잉·멤버)이 차단·삭제된 번치인지. 그 번치 홈과 내용(번들·목록) 응답으로 판단
 * 삭제면 「삭제된 번치예요.」를 예약하고 이전 화면으로 보냄(기능명세 5.10.1 예외 처리, 한 번만)
 */
export function useUnavailableBunch({
  bunchId,
  viewerId,
  access,
  homeError,
  contentErrors,
  blocked: blockedHere = false,
}: {
  bunchId: string;
  /** 지금 내 번치(명의). 받기 전 undefined, 없으면 null */
  viewerId: string | null | undefined;
  access: BlockAccess;
  homeError: unknown;
  /** 지금 볼 수 있는 내용 요청의 오류(홈을 받은 뒤 차단·삭제됐으면 여기서 먼저 알게 됨) */
  contentErrors: readonly unknown[];
  /** 화면이 따로 아는 차단(방금 차단함 등) */
  blocked?: boolean;
}) {
  const router = useRouter();
  const backOr = useBackOr();
  const mounted = useMountedRef();
  const contentBlocked = contentErrors.some(isBlockedBunchError);
  const contentDeleted = contentErrors.some(isDeletedBunchContentError);
  const homeBlocked = isBlockedBunchError(homeError);
  const homeDeleted = isDeletedBunchError(homeError);
  const blocked = access === 'blocked' || blockedHere || homeBlocked || contentBlocked;
  // 내가 차단한 번치는 접근 제한이 앞서, 차단 여부를 확인한 뒤(visible)에만 떠남
  const gone = !blocked && (homeDeleted || contentDeleted);

  // 내용 응답으로만 알았으면 홈도 다시 받음(돌아간 프로필이 옛 캐시로 정상처럼 보이지 않게)
  const outdated = (contentBlocked || contentDeleted) && !homeBlocked && !homeDeleted;
  const syncing = useRef(false);
  const [synced, setSynced] = useState(false);
  const refreshHome = useRefreshOtherBunchHome();
  useEffect(() => {
    if (!outdated || syncing.current) return;
    syncing.current = true;
    void refreshHome(bunchId, viewerId).finally(() => setSynced(true));
  }, [outdated, refreshHome, bunchId, viewerId]);

  const leaving = gone && access === 'visible' && (homeDeleted || synced);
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
