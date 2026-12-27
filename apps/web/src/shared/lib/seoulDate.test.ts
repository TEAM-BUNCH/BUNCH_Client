import { describe, expect, it } from 'vitest';
import { addDays, daysBetween, formatDottedDate, formatSpelledDate, toSeoulDay } from './seoulDate';

describe('seoulDate', () => {
  it('takes the Seoul calendar date regardless of the UTC date', () => {
    // UTC 12월 31일 15시 = 서울 1월 1일 0시
    expect(formatDottedDate(toSeoulDay('2026-12-31T15:00:00Z'))).toBe('2027.01.01');
    expect(formatDottedDate(toSeoulDay('2026-12-31T14:59:59Z'))).toBe('2026.12.31');
  });

  it('adds days across month and year ends and counts days between dates', () => {
    const end = toSeoulDay('2026-12-31T14:59:59Z');
    expect(formatSpelledDate(addDays(end, 1))).toBe('2027년 1월 1일');
    expect(formatSpelledDate(addDays(toSeoulDay('2027-02-28T03:00:00Z'), 1))).toBe(
      '2027년 3월 1일',
    );
    expect(daysBetween(toSeoulDay('2026-12-25T03:00:00Z'), end)).toBe(6);
  });
});
