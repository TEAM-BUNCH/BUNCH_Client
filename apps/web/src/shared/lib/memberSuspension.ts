import { isApiError } from '@app/api-core';
import { MEMBER_SUSPENDED_CODE } from '../api/sessionCodes';
import { createListeners } from './listeners';

/** 이용 제한 거절(403 `USER_008`)로 끝난 요청의 오류인지 */
export const isMemberSuspendedError = (error: unknown) =>
  isApiError(error) && error.status === 403 && error.code === MEMBER_SUSPENDED_CODE;

let notified = false;
let noticeEnabled = false;
const { subscribe, emit } = createListeners();

/**
 * 앱을 쓰는 중 서버가 이용 제한(403 `USER_008`)으로 요청을 거절했다는 신호(기능명세서 1.6.1)
 * 요청 클라이언트(`bffApi`)가 켜고, 이용 제한 안내 창(auth `AuthGate`)이 읽고 끔. shared가 feature를 import하지 않게 저장소로 이음
 * 끌 때까지 켜진 채라 여러 요청이 함께 거절돼도 안내는 한 번
 * `noticeEnabled`: 지금 거절되면 안내 창을 띄울 수 있는지(회원 화면을 쓰던 중). 아니면(이미 이용 제한 화면들) 공통 실패 토스트로 알림
 */
export const memberSuspension = {
  subscribe,
  isNotified: () => notified,
  notify: () => {
    if (notified) return;
    notified = true;
    emit();
  },
  isNoticeEnabled: () => noticeEnabled,
  setNoticeEnabled: (enabled: boolean) => {
    noticeEnabled = enabled;
  },
  clear: () => {
    if (!notified) return;
    notified = false;
    emit();
  },
};
