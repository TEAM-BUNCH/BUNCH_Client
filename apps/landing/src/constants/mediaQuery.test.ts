import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { MEDIA_QUERY } from './mediaQuery';

it('데스크톱 배치 조건이 CSS의 desktop variant와 같다', () => {
  const css = readFileSync('src/app/globals.css', 'utf8');

  expect(css).toContain(`@custom-variant desktop (@media ${MEDIA_QUERY.desktop});`);
});
