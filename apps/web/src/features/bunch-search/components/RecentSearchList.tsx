import { RecentSearchListItem } from '@app/design-system/web';
import type { RecentSearchBunch } from '../lib/types';
import { BUNCH_SEARCH_MESSAGES as text } from '../constants/messages';

/** 지운 줄 대신 초점을 받을 X 버튼을 찾는 선택자(줄 표식 안의 마지막 버튼이 X) */
export const RECENT_REMOVE_BUTTON_SELECTOR = '[data-recent-search-row] > button:last-child';

type RecentSearchListProps = {
  bunches: readonly RecentSearchBunch[];
  onOpenBunch: (_bunch: RecentSearchBunch) => void;
  onRemove: (_bunch: RecentSearchBunch) => void;
  onClearAll: () => void;
};

/**
 * 최근 검색(6.4.2): 「최근 검색」 + 「모두 지우기」, 줄을 누르면 번치 프로필, X는 한 줄 삭제(확인 없음)
 * 비었으면 영역을 그리지 않음(부르는 쪽이 판단)
 */
export function RecentSearchList({
  bunches,
  onOpenBunch,
  onRemove,
  onClearAll,
}: RecentSearchListProps) {
  return (
    <section aria-labelledby="bunch-search-recent" className="gap-s8 flex flex-col">
      <div className="px-padding-p8 flex items-center justify-between">
        <h2 id="bunch-search-recent" className="typography-body-2-medium text-text-primary">
          {text.recentTitle}
        </h2>
        <button
          type="button"
          aria-label={text.clearAllLabel}
          onClick={onClearAll}
          // 보이는 글자는 그대로, 누르는 범위만 위아래로 넓힘
          className="typography-body-2-medium text-text-quaternary focus-visible:outline-border-brand rounded-r2 relative cursor-pointer touch-manipulation before:absolute before:-inset-x-1 before:-inset-y-3 focus-visible:outline-2"
        >
          {text.clearAll}
        </button>
      </div>
      <ul className="px-padding-p8 flex flex-col">
        {bunches.map((bunch) => (
          <li key={bunch.id}>
            <RecentSearchListItem
              data-recent-search-row=""
              name={bunch.name}
              imageSrc={bunch.imageSrc}
              isPrivate={bunch.isPrivate}
              privateLabel={text.privateBunch}
              description={bunch.introduction || undefined}
              onSelect={() => onOpenBunch(bunch)}
              onRemove={() => onRemove(bunch)}
              removeLabel={text.removeRecent(bunch.name)}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}
