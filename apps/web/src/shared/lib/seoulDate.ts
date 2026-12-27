/**
 * 서울 날짜 계산(기기 시간대와 무관). 날짜는 그날 UTC 자정의 Date로 다룸
 */
const DAY_MS = 24 * 60 * 60 * 1000;

const seoulDate = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Asia/Seoul',
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
});

/** 시각(ISO-8601)의 서울 날짜 */
export const toSeoulDay = (iso: string) => {
  const parts = Object.fromEntries(
    seoulDate.formatToParts(new Date(iso)).map(({ type, value }) => [type, value]),
  );
  return new Date(Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day)));
};

export const addDays = (day: Date, days: number) => new Date(day.getTime() + days * DAY_MS);

/** 두 날짜 사이의 일 수(같은 날이면 0) */
export const daysBetween = (from: Date, to: Date) =>
  Math.round((to.getTime() - from.getTime()) / DAY_MS);

const pad = (value: number) => String(value).padStart(2, '0');

/** `YYYY.MM.DD` */
export const formatDottedDate = (day: Date) =>
  `${day.getUTCFullYear()}.${pad(day.getUTCMonth() + 1)}.${pad(day.getUTCDate())}`;

/** `YYYY년 M월 D일` */
export const formatSpelledDate = (day: Date) =>
  `${day.getUTCFullYear()}년 ${day.getUTCMonth() + 1}월 ${day.getUTCDate()}일`;
