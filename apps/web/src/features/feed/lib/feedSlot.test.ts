import { describe, expect, it } from 'vitest';
import type { FeedEntry } from '../model/feed';
import type { FeedAd, FeedBundle } from './types';
import { slotOf, withHiddenSlot } from './feedSlot';

const bundle = (id: string): FeedEntry => ({
  kind: 'bundle',
  segment: 'PUBLIC',
  bundle: { id } as FeedBundle,
});
const ad = (key: string, id = key): FeedEntry => ({ kind: 'ad', key, ad: { id } as FeedAd });
const done: FeedEntry = { kind: 'followingDone' };
const names = (entries: readonly FeedEntry[]) =>
  entries.map((entry) =>
    entry.kind === 'bundle' ? entry.bundle.id : entry.kind === 'ad' ? entry.key : entry.kind,
  );
const hidden = { id: '71' } as FeedAd;

describe('withHiddenSlot', () => {
  const slot = {
    ...slotOf([bundle('1'), done, bundle('2'), ad('x'), bundle('3')], 'x'),
    ad: hidden,
  };

  it.each([
    ['앞 항목이 그대로면 그 뒤', [bundle('1'), done, bundle('2'), bundle('3')], 3],
    ['바로 앞 항목이 빠졌으면 남은 가장 가까운 앞 항목 뒤', [bundle('1'), done, bundle('3')], 2],
    ['앞에 새 항목이 생겨도 같은 항목 뒤', [bundle('0'), bundle('1'), done, bundle('2')], 4],
    ['앞 항목이 모두 빠졌으면 맨 앞', [bundle('3')], 0],
    ['목록이 비었으면 혼자', [], 0],
  ])('%s에 둔다', (_, entries, index) => {
    const result = withHiddenSlot(entries, slot);

    expect(names(result).indexOf('x')).toBe(index);
    expect(result).toHaveLength(entries.length + 1);
  });

  it('위쪽의 같은 광고가 빠져 다른 광고의 순번이 당겨져도 바로 앞 광고 뒤에 둔다', () => {
    const entries = [
      bundle('1'),
      ad('ad-71-0-1', '71'),
      bundle('2'),
      ad('ad-72-0-3', '72'),
      ad('x', '71'),
    ];
    const result = withHiddenSlot([bundle('1'), bundle('2'), ad('ad-72-0-2', '72')], {
      ...slotOf(entries, 'x'),
      ad: hidden,
    });

    expect(names(result)).toEqual(['1', '2', 'ad-72-0-2', 'x']);
  });
});
