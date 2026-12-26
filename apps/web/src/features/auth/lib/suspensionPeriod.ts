import {
  addDays,
  daysBetween,
  formatDottedDate as dotted,
  formatSpelledDate as spelled,
  toSeoulDay,
} from '@/shared/lib/seoulDate';
import type { MemberSuspension } from '../api/suspension';
import { SUSPENSION_MESSAGES, SUSPENSION_REASON_TEXT } from '../constants/suspension';

export type SuspensionView = {
  title: string;
  description: string;
  /** 제한 시작일 「YYYY.MM.DD 이용 제한」 */
  startedLabel: string;
  reason: string;
  period: string;
  scope: string;
};

/**
 * 이용 제한 정보를 화면 문구로(기능명세서 1.6.1)
 * 기간제: 종료일은 endsAt의 서울 날짜(시작일을 1일째로 센 N일째), 다시 이용할 수 있는 날은 종료일 다음 날 00:00
 * 서버가 실제로 제한을 푸는 시각은 종료일 23:59:59 뒤라 화면의 00:00과 1초 차이가 있음(표시 기준은 명세)
 */
export const describeSuspension = (suspension: MemberSuspension): SuspensionView => {
  const start = toSeoulDay(suspension.startedAt);
  const common = {
    startedLabel: `${dotted(start)} 이용 제한`,
    reason: SUSPENSION_REASON_TEXT[suspension.reason],
  };
  if (suspension.type === 'PERMANENT') {
    return {
      ...common,
      title: SUSPENSION_MESSAGES.permanentTitle,
      description: SUSPENSION_MESSAGES.permanentDescription,
      period: SUSPENSION_MESSAGES.permanentPeriod,
      scope: SUSPENSION_MESSAGES.permanentScope,
    };
  }
  const end = toSeoulDay(suspension.endsAt);
  const days = daysBetween(start, end) + 1;
  const reopen = addDays(end, 1);
  return {
    ...common,
    title: SUSPENSION_MESSAGES.temporaryTitle,
    description: `${spelled(reopen)} 00:00부터 다시 이용할 수 있어요.`,
    period: `${days}일 (${dotted(start)} - ${dotted(end)} 23:59)`,
    scope: SUSPENSION_MESSAGES.temporaryScope,
  };
};
