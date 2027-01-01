import type { FeedEntry } from '../model/feed';
import type { FeedAd } from './types';

/** 피드에서 광고 카드를 누른 자리: 카드 key와 그 앞 항목들(화면 순서), 누를 때 스크롤 영역 안의 카드 위치(px) */
export type FeedSlot = { key: string; before: readonly string[]; top?: number | undefined };

/** 상세에서 숨긴 광고가 있던 자리 */
export type HiddenSlot = FeedSlot & { ad: FeedAd };

// 광고 key는 받은 순번이라 앞 광고가 빠지면 바뀜: 광고 ID와 몇 번째로 나온 그 광고인지로 구분
const idsOf = (entries: readonly FeedEntry[]) => {
  const seen = new Map<string, number>();
  return entries.map((entry) => {
    if (entry.kind === 'bundle') return entry.bundle.id;
    if (entry.kind !== 'ad') return entry.kind;
    const nth = seen.get(entry.ad.id) ?? 0;
    seen.set(entry.ad.id, nth + 1);
    return `ad-${entry.ad.id}-${nth}`;
  });
};

export const slotOf = (entries: readonly FeedEntry[], key: string, top?: number): FeedSlot => {
  const at = entries.findIndex((entry) => entry.kind === 'ad' && entry.key === key);
  return { key, before: idsOf(entries).slice(0, Math.max(at, 0)), top };
};

/**
 * 목록에서 빠진 광고를 있던 자리에 다시 넣음(숨김 안내를 보이는 동안)
 * 그사이 피드를 다시 받아 앞 항목이 빠졌을 수 있어, 남아 있는 가장 가까운 앞 항목 뒤에 둠(하나도 없으면 맨 앞)
 */
export const withHiddenSlot = (
  entries: readonly FeedEntry[],
  { key, before, ad }: HiddenSlot,
): FeedEntry[] => {
  const ids = idsOf(entries);
  const anchor = before.findLast((id) => ids.includes(id));
  const at = anchor === undefined ? 0 : ids.indexOf(anchor) + 1;
  return [...entries.slice(0, at), { kind: 'ad', key, ad }, ...entries.slice(at)];
};
