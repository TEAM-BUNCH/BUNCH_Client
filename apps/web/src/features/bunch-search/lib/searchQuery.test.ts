import { describe, expect, it } from 'vitest';
import { clampSearchInput, normalizeSearchQuery } from './searchQuery';

describe('번치 검색어 규칙', () => {
  it('앞뒤 공백을 빼고 NFC로 맞춘다(공백뿐이면 빈 글자)', () => {
    expect(normalizeSearchQuery('  산책 ')).toBe('산책');
    expect(normalizeSearchQuery('   ')).toBe('');
    // 풀어 쓴 한글(NFD) → 모아 쓴 한글
    expect(normalizeSearchQuery('\u1100\u1161')).toBe('가');
  });

  it('코드포인트 12자까지 남기고 앞 공백은 세지 않는다', () => {
    expect(clampSearchInput('가'.repeat(13))).toBe('가'.repeat(12));
    expect(clampSearchInput('😀'.repeat(13))).toBe('😀'.repeat(12));
    expect(clampSearchInput(`  ${'a'.repeat(13)}`)).toBe(`  ${'a'.repeat(12)}`);
    // 12자 이하는 입력 그대로(NFD 조합 중 글자도 건드리지 않음)
    expect(clampSearchInput('\u1100\u1161')).toBe('\u1100\u1161');
  });
});
