import { captureException } from '@sentry/nextjs';
import type { RealtimeErrorKind, StompConnection } from './stompConnection';
import { reportApiError, shouldReportApiError } from '../lib/reportApiError';

/** 같은 종류의 실패는 이 간격에 한 번만 보고(무료 플랜 한도, 붙자마자 끊기는 연결·서버 배포 때 반복됨) */
const REPORT_INTERVAL_MS = 10 * 60_000;
/** 이만큼 숨겨졌다 돌아오면 연결됨이어도 새 연결로 갈아 끼움(하트비트가 없어 그사이 죽은 연결을 모름) */
const LONG_HIDDEN_MS = 30_000;

/** 실시간 연결 실패를 종류별로 간격을 두고 보고하는 함수를 만듦 */
export const createRealtimeReporter = () => {
  const reportedAt = new Map<RealtimeErrorKind, number>();
  return (kind: RealtimeErrorKind, error?: unknown) => {
    const last = reportedAt.get(kind);
    if (last !== undefined && Date.now() - last < REPORT_INTERVAL_MS) return;
    // 토큰 발급은 API 오류 기준을 따름(401·403·네트워크는 보고하지 않음)
    if (kind === 'token' && !shouldReportApiError(error)) return;
    reportedAt.set(kind, Date.now());
    if (kind === 'token') {
      reportApiError(error);
      return;
    }
    if (kind === 'handler') {
      captureException(error, { fingerprint: ['realtime', kind] });
      return;
    }
    // frame 내용·주소·토큰 없이 고정 문구만
    const failure = new Error(`Realtime ${kind}`);
    failure.name = 'RealtimeError';
    captureException(failure, { fingerprint: ['realtime', kind] });
  };
};

/** 네트워크·화면이 돌아오면 재연결 대기를 기다리지 않고 연결을 이어 붙임. 반환한 함수로 해제 */
export const resumeOnReturn = (
  connection: Pick<StompConnection, 'refresh' | 'resume'>,
  beforeResume?: () => void,
) => {
  const resume = () => {
    beforeResume?.();
    connection.resume();
  };
  let hiddenAt: number | undefined;
  const onVisibility = () => {
    if (document.visibilityState === 'hidden') {
      hiddenAt = Date.now();
      return;
    }
    if (hiddenAt !== undefined && Date.now() - hiddenAt >= LONG_HIDDEN_MS) connection.refresh();
    hiddenAt = undefined;
    resume();
  };
  window.addEventListener('online', resume);
  document.addEventListener('visibilitychange', onVisibility);
  return () => {
    window.removeEventListener('online', resume);
    document.removeEventListener('visibilitychange', onVisibility);
  };
};
