import { FollowListItem } from '@app/design-system/web';
import { type RefObject, useLayoutEffect, useRef } from 'react';
import { useIntersectionObserver } from 'react-simplikit';
import type { SearchResultBunch } from '../lib/types';
import { BUNCH_SEARCH_MESSAGES as text } from '../constants/messages';

/** 이어서 받기 상태(검색 결과 infinite query) */
export type SearchMoreState = {
  hasNextPage: boolean;
  isFetching: boolean;
  isFetchingNextPage: boolean;
  isFetchNextPageError: boolean;
  fetchNextPage: () => Promise<unknown>;
  /** 받은 쪽 수(쪽이 붙을 때마다 감지 요소를 새로 붙여 아직 보이면 바로 다음 쪽을 받음) */
  pageCount: number;
};

type SearchResultListProps = {
  bunches: readonly SearchResultBunch[];
  /** 결과를 받은 검색어. 이름에서 처음 일치하는 글자만 굵게(Figma 번치 검색-5) */
  query: string;
  more: SearchMoreState;
  /** 스크롤 복원 기준(목록) */
  listRef: RefObject<HTMLUListElement | null>;
  onOpenBunch: (_bunch: SearchResultBunch) => void;
};

/**
 * 끝이 보이면 다음 쪽. 실패하면 받은 결과는 두고, 감지 요소를 그대로 두어 다시 스크롤해 끝이 보일 때 재시도(6.4.4 예외)
 * 실패 직후 다시 붙이면 보이는 즉시 또 요청하므로 감지 요소는 쪽이 붙을 때만 새로 붙임
 */
function SearchMore({ more }: { more: SearchMoreState }) {
  const { hasNextPage, isFetching, isFetchingNextPage, isFetchNextPageError, fetchNextPage } = more;
  // 감지는 commit 중 지난 렌더의 함수로 불릴 수 있어 진행 여부는 ref로 읽음
  const fetchingRef = useRef(isFetching);
  useLayoutEffect(() => {
    fetchingRef.current = isFetching;
  }, [isFetching]);
  const observe = useIntersectionObserver<HTMLSpanElement>((entry) => {
    if (entry.isIntersecting && !fetchingRef.current) void fetchNextPage();
  }, {});
  if (!hasNextPage && !isFetchNextPageError) return null;
  return (
    <div className="relative h-px">
      <span
        key={more.pageCount}
        ref={observe}
        aria-hidden="true"
        className="absolute bottom-0 size-px"
      />
      <p role="status" className="sr-only">
        {isFetchingNextPage ? text.moreLoading : isFetchNextPageError ? text.moreFailed : ''}
      </p>
    </div>
  );
}

/** 검색 결과(6.4.4): 이미지·이름(검색어 일치 글자만 굵게)·비공개 자물쇠·한 줄 소개, 지금 번치 줄은 버튼 없이 번치 메인으로 */
export function SearchResultList({
  bunches,
  query,
  more,
  listRef,
  onOpenBunch,
}: SearchResultListProps) {
  return (
    <>
      <ul ref={listRef} className="px-padding-p8 flex flex-col">
        {bunches.map((bunch) => (
          <li key={bunch.id}>
            <FollowListItem
              name={bunch.name}
              highlight={query}
              imageSrc={bunch.imageSrc}
              isPrivate={bunch.isPrivate}
              privateLabel={text.privateBunch}
              metaStyle="description"
              meta={bunch.introduction || undefined}
              onProfileClick={() => onOpenBunch(bunch)}
            />
          </li>
        ))}
      </ul>
      <SearchMore more={more} />
    </>
  );
}
