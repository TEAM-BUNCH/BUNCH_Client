import { render, screen } from '@testing-library/react';
import { createRef } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SearchResultBunch } from '../lib/types';
import { SearchResultList, type SearchMoreState } from './SearchResultList';

const bunch: SearchResultBunch = {
  id: '3',
  name: '캠핑러버',
  imageSrc: '/bunch.png',
  isPrivate: false,
  introduction: '주말마다 캠핑장을 찾아다니는 넷',
  followStatus: 'none',
  followId: undefined,
  isCurrent: false,
};

const moreOf = (state: Partial<SearchMoreState>): SearchMoreState => ({
  hasNextPage: true,
  isFetching: false,
  isFetchingNextPage: false,
  isFetchNextPageError: false,
  fetchNextPage: vi.fn(() => Promise.resolve()),
  pageCount: 1,
  ...state,
});

const listOf = (more: SearchMoreState) => (
  <SearchResultList
    bunches={[bunch]}
    query="캠핑"
    more={more}
    listRef={createRef()}
    onOpenBunch={vi.fn()}
  />
);
const renderList = (more: SearchMoreState) => render(listOf(more));

const FAILED = '검색 결과를 더 불러오지 못했어요. 다시 스크롤하면 이어서 불러와요';
// 화면에 보이는 실패 문구(낭독은 상태 영역이 맡아 숨김)
const visibleFailed = () =>
  screen.queryAllByText(FAILED).find((node) => node.getAttribute('aria-hidden') === 'true');

// 목록 끝 표시를 관찰하면 바로 화면에 보인 것으로 알림(번치 홈 listPaging 테스트와 같은 방식)
class VisibleObserver {
  private readonly callback: IntersectionObserverCallback;
  constructor(callback: IntersectionObserverCallback) {
    this.callback = callback;
  }
  observe() {
    this.callback(
      [{ isIntersecting: true } as IntersectionObserverEntry],
      this as unknown as IntersectionObserver,
    );
  }
  unobserve() {}
  disconnect() {}
  takeRecords() {
    return [];
  }
}

beforeEach(() => {
  vi.stubGlobal('IntersectionObserver', VisibleObserver);
  return () => vi.unstubAllGlobals();
});

describe('검색 결과 이어 받기', () => {
  it('실패하면 받은 결과를 두고 목록 끝에 실패 문구를 보이며 상태 영역으로도 읽는다', () => {
    renderList(moreOf({ isFetchNextPageError: true }));

    expect(screen.getByRole('button', { name: /캠핑러버/ })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(FAILED);
    expect(visibleFailed()).toBeDefined();
    expect(visibleFailed()).not.toHaveClass('sr-only');
  });

  it('다시 받는 동안에는 실패 문구를 남기고 낭독만 받는 중으로 바꾼다', () => {
    renderList(moreOf({ isFetchNextPageError: true, isFetchingNextPage: true, isFetching: true }));

    expect(visibleFailed()).toBeDefined();
    expect(screen.getByRole('status')).toHaveTextContent('검색 결과를 더 불러오고 있어요');
  });

  it('끝이 보이면 다음 쪽을 받고, 실패한 뒤에는 바로 다시 받지 않으며 새 쪽이 붙으면 다시 감지한다', () => {
    const fetchNextPage = vi.fn(() => Promise.resolve());
    const { rerender } = render(listOf(moreOf({ fetchNextPage })));
    expect(fetchNextPage).toHaveBeenCalledTimes(1);

    rerender(listOf(moreOf({ fetchNextPage, isFetchNextPageError: true })));
    expect(fetchNextPage).toHaveBeenCalledTimes(1);

    rerender(listOf(moreOf({ fetchNextPage, pageCount: 2 })));
    expect(fetchNextPage).toHaveBeenCalledTimes(2);
  });

  it('끝까지 받았으면 이어 받기 영역을 그리지 않는다', () => {
    renderList(moreOf({ hasNextPage: false }));

    expect(screen.queryByRole('status')).toBeNull();
  });
});
