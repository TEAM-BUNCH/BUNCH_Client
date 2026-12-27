import type { MemberSuspension } from '../api/suspension';
import { SUSPENSION_MESSAGES, SUSPENSION_REASON_TEXT } from '../constants/suspension';

const DAY_MS = 24 * 60 * 60 * 1000;

// 제한 기간은 서울 날짜로 셈(서버가 KST 자정 기준으로 저장). 기기 시간대와 상관없이 같은 날짜를 보여 줌
const seoulDate = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Asia/Seoul',
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
});

/** 시각의 서울 날짜를 그날 UTC 자정의 Date로(날짜끼리 빼고 더하기용) */
const toSeoulDay = (iso: string) => {
  const parts = Object.fromEntries(
    seoulDate.formatToParts(new Date(iso)).map(({ type, value }) => [type, value]),
  );
  return new Date(Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day)));
};

const pad = (value: number) => String(value).padStart(2, '0');
/** `YYYY.MM.DD` */
const dotted = (day: Date) =>
  `${day.getUTCFullYear()}.${pad(day.getUTCMonth() + 1)}.${pad(day.getUTCDate())}`;
/** `YYYY년 M월 D일` */
const spelled = (day: Date) =>
  `${day.getUTCFullYear()}년 ${day.getUTCMonth() + 1}월 ${day.getUTCDate()}일`;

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
  const days = Math.round((end.getTime() - start.getTime()) / DAY_MS) + 1;
  const reopen = new Date(end.getTime() + DAY_MS);
  return {
    ...common,
    title: SUSPENSION_MESSAGES.temporaryTitle,
    description: `${spelled(reopen)} 00:00부터 다시 이용할 수 있어요.`,
    period: `${days}일 (${dotted(start)} - ${dotted(end)} 23:59)`,
    scope: SUSPENSION_MESSAGES.temporaryScope,
  };
};
