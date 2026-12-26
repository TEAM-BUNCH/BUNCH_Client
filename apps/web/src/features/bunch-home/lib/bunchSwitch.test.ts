import { describe, expect, it } from 'vitest';
import { recentBunchIdOf, switchStatus } from './bunchSwitch';

describe('recentBunchIdOf', () => {
  it('지금 번치를 빼고 들어갈 수 있는 첫 번치를 고른다(서버가 최근 순으로 줌)', () => {
    const bunches = [
      { id: '1', access: 'active' as const },
      { id: '2', access: 'removed' as const },
      { id: '3', access: 'active' as const },
    ];
    expect(recentBunchIdOf(bunches, '1')).toBe('3');
  });

  it('갈 번치가 없으면 없다', () => {
    expect(recentBunchIdOf([{ id: '1', access: 'active' as const }], '1')).toBeUndefined();
  });
});

describe('switchStatus', () => {
  it('삭제·내보내짐·이용 제한 번치는 들어갈 수 없는 줄, 지금 번치는 상태와 상관없이 지금 번치(5.2.6은 번치 화면 담당)', () => {
    expect(switchStatus({ id: '2', access: 'suspended' }, '1')).toBe('unavailable');
    expect(switchStatus({ id: '2', access: 'deleted' }, '1')).toBe('unavailable');
    expect(switchStatus({ id: '1', access: 'suspended' }, '1')).toBe('current');
    expect(switchStatus({ id: '2', access: 'active' }, '1')).toBe('default');
  });

  it('최근 번치(두 번 누르기)로 이용 제한된 번치는 고르지 않는다', () => {
    expect(
      recentBunchIdOf(
        [
          { id: '1', access: 'active' },
          { id: '2', access: 'suspended' },
        ],
        '1',
      ),
    ).toBeUndefined();
  });
});
