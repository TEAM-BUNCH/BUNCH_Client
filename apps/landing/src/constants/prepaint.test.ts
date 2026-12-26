import { expect, it } from 'vitest';
import { PREPAINT, PREPAINT_FROM } from './prepaint';

it('장면 묶음마다 다른 시각에 미리 그리기를 시작하고, 모두 끄기 전에 시작한다', () => {
  const starts = [
    PREPAINT_FROM.phone,
    PREPAINT_FROM.video,
    PREPAINT_FROM.steps,
    PREPAINT_FROM.people,
  ];

  expect(starts).toEqual([...starts].sort((a, b) => a - b));
  expect(new Set(starts).size).toBe(starts.length);
  expect(Math.max(...starts)).toBeLessThan(PREPAINT.until);
});
