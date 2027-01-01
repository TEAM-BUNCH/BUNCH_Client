'use client';

import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import {
  type ChangeEvent,
  type CompositionEvent,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { useDebounce } from 'react-simplikit';
import { openTabPath } from '@/shared/bridge/client';
import { useScrollInHistory } from '@/shared/hooks/scroll/useScrollInHistory';
import { useBackOr } from '@/shared/hooks/useBackOr';
import { isBunchSuspendedError } from '@/shared/lib/memberSuspension';
import { readHistoryEntry, removeHistoryEntry } from '@/shared/lib/navigation/historyEntry';
import { replaceUrl } from '@/shared/lib/navigation/replaceUrl';
import { loadFailed } from '@/shared/query/loadFailed';
import { myProfileQueryOptions } from '@/shared/query/myProfile';
import type { RecentSearchBunch, RecommendedBunch, SearchResultBunch } from '../lib/types';
import { BUNCH_SEARCH_MESSAGES as text } from '../constants/messages';
import { BUNCH_SEARCH_PATHS } from '../constants/paths';
import { type SendFollow, useBunchSearchFollow } from '../hooks/useBunchSearchFollow';
import { clampSearchInput, normalizeSearchQuery } from '../lib/searchQuery';
import {
  recentSearchesQueryOptions,
  recommendedBunchesQueryOptions,
  searchResultsQueryOptions,
  useClearRecentSearchesMutation,
  useDeleteRecentSearchMutation,
  useSaveRecentSearchMutation,
} from '../queries/bunchSearch';
import { BunchSearchScreen, type BunchSearchView } from './BunchSearchScreen';
import { RECENT_REMOVE_BUTTON_SELECTOR } from './RecentSearchList';

// 지금 검색어를 이 history 항목에 적어 두는 키
// 주소만 바꾸므로(replaceState) route의 q는 처음 진입한 값으로 남음. 프로필에서 뒤로 돌아오면 이 값으로 검색어를 되살림
const QUERY_HISTORY_KEY = 'bunchSearchQuery';

const initialInputOf = (initialQuery: string) => {
  const saved = readHistoryEntry(QUERY_HISTORY_KEY);
  return clampSearchInput(normalizeSearchQuery(typeof saved === 'string' ? saved : initialQuery));
};

// 입력이 이만큼 멈추면 검색(6.4.4, 기획에 값이 없어 위치 검색 시트의 400ms에 맞춤)
const SEARCH_DELAY_MS = 400;

type BunchSearchProps = {
  /** 주소의 검색어(첫 진입·새로고침 때 씀, 뒤로 돌아오면 history 항목의 검색어가 먼저). 12자를 넘으면 잘라 씀 */
  initialQuery: string;
  /** 다른 기능의 화면 주소(route가 조합) */
  links: { feed: string; bunchHome: string; otherBunch: (_bunchId: string) => string };
  /** 팔로우 요청은 번치 쪽 기능이 보냄(route가 조합). 실패 안내도 그쪽이 띄움 */
  follow: SendFollow;
};

const inputOf = (field: HTMLElement | null) => field?.querySelector('input') ?? null;

/**
 * 번치 검색 화면과 검색·최근 검색·추천 요청을 잇는 컨테이너(기능명세서 6.4)
 * 검색어는 주소 `?q=`에 두고, 결과는 캐시에 남겨 프로필에서 돌아오면 검색어·결과·스크롤을 그대로 보임
 */
export function BunchSearch({ initialQuery, links, follow }: BunchSearchProps) {
  const router = useRouter();
  const backOr = useBackOr();
  const meQuery = useQuery(myProfileQueryOptions());
  const me = meQuery.data;
  // 받기 전 undefined, 소속 번치 없음 null
  const viewerId = me === undefined ? undefined : (me.bunch?.id ?? null);

  const [input, setInput] = useState(() => initialInputOf(initialQuery));
  // 요청하는 검색어(앞뒤 공백 제거·NFC). 비면 최근 검색·추천을 보임
  const [query, setQuery] = useState(() => normalizeSearchQuery(input));
  const debouncedSetQuery = useDebounce((next: string) => setQuery(next), SEARCH_DELAY_MS);
  // 한글 조합 중에는 자르지 않음(조합이 끝날 때 자름)
  const composingRef = useRef(false);

  const fieldRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);

  const results = useInfiniteQuery(searchResultsQueryOptions(viewerId, query));
  const recent = useQuery(recentSearchesQueryOptions(viewerId));
  const recommended = useQuery(recommendedBunchesQueryOptions(viewerId));
  const deleteRecent = useDeleteRecentSearchMutation(viewerId);
  const clearRecent = useClearRecentSearchesMutation(viewerId);
  const saveRecent = useSaveRecentSearchMutation(viewerId);
  const followControls = useBunchSearchFollow({
    viewerId,
    send: follow,
    onBlocked: (bunchId) => openBunch(bunchId, { current: false, save: false }),
  });

  // Next 이동 없이 주소와 history 항목에 지금 검색어를 적음(같은 항목이라 스크롤 저장도 이어짐)
  useEffect(() => {
    replaceUrl(BUNCH_SEARCH_PATHS.withQuery(query), { [QUERY_HISTORY_KEY]: query });
  }, [query]);

  // 검색어가 바뀌면 맨 위부터 보이고, 이전 결과에서 저장한 스크롤 위치도 지움(돌아왔을 때 다른 목록의 위치로 복원되지 않게)
  // 첫 그림(뒤로 돌아온 복원 포함)은 건드리지 않음
  const scrolledQueryRef = useRef(query);
  useLayoutEffect(() => {
    if (scrolledQueryRef.current === query) return;
    scrolledQueryRef.current = query;
    removeHistoryEntry('pageScroll');
    const main = titleRef.current?.closest('main');
    if (main) main.scrollTop = 0;
  }, [query]);

  const changeInput = (value: string) => {
    setInput(value);
    // 조합 중이라 입력이 12자를 넘어도 요청은 12자까지(서버 규칙)
    debouncedSetQuery(clampSearchInput(normalizeSearchQuery(value)));
  };
  const handleInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    const { value } = event.currentTarget;
    changeInput(composingRef.current ? value : clampSearchInput(value));
  };
  const handleCompositionEnd = (event: CompositionEvent<HTMLInputElement>) => {
    composingRef.current = false;
    changeInput(clampSearchInput(event.currentTarget.value));
  };
  // 키보드 검색 버튼: 기다리지 않고 지금 검색어로 검색하고 키보드를 내림
  const handleSubmit = () => {
    debouncedSetQuery.cancel();
    setQuery(clampSearchInput(normalizeSearchQuery(input)));
    inputOf(fieldRef.current)?.blur();
  };
  // 지우기: 최근 검색·추천으로 돌아감. 검색창 초점은 SearchField가 돌려 줘서 키보드는 그대로
  const handleClear = () => {
    debouncedSetQuery.cancel();
    setInput('');
    setQuery('');
  };
  const dismissKeyboard = () => {
    const field = inputOf(fieldRef.current);
    if (field && document.activeElement === field) field.blur();
  };

  // 지금 번치는 번치 메인 탭으로. 결과 줄은 서버의 current, 그 밖의 줄은 내 번치 id로 판단
  // 최근 검색 저장은 결과 줄에서 들어갈 때만(6.4.2 서버 규칙)
  const openBunch = (bunchId: string, { current, save }: { current: boolean; save: boolean }) => {
    // 이동 중에 기다리던 검색어가 반영되면 history 항목의 검색어가 바뀌어 돌아왔을 때 다른 결과가 보이므로 취소
    debouncedSetQuery.cancel();
    if (current) {
      openTabPath(links.bunchHome, (href) => router.push(href));
      return;
    }
    // 저장은 이동을 기다리지 않음(실패해도 프로필은 엶). 소속 번치가 없으면 서버가 거부(CURRENT_BUNCH_REQUIRED)해 보내지 않음
    if (save && viewerId) saveRecent.mutate(bunchId);
    router.push(links.otherBunch(bunchId));
  };

  // 지운 줄 대신 초점을 받을 줄 순번. 캐시 반영(알림은 다음 틱)보다 먼저 정해 두고, 바뀐 목록이 그려진 뒤 옮김
  // 남은 줄이 없으면 화면 제목으로(검색창으로 옮기면 키보드가 올라옴)
  const focusAfterRemoveRef = useRef<number | null>(null);
  const recentItems = recent.data;
  useLayoutEffect(() => {
    const index = focusAfterRemoveRef.current;
    if (index === null) return;
    focusAfterRemoveRef.current = null;
    const buttons = document.querySelectorAll<HTMLButtonElement>(RECENT_REMOVE_BUTTON_SELECTOR);
    (buttons[Math.min(index, buttons.length - 1)] ?? titleRef.current)?.focus();
  }, [recentItems]);

  const removeRecent = (bunch: RecentSearchBunch) => {
    const index = recentItems?.findIndex((item) => item.id === bunch.id) ?? -1;
    deleteRecent.mutate(bunch, {
      onSuccess: () => {
        focusAfterRemoveRef.current = Math.max(0, index);
      },
    });
  };
  const clearAllRecent = () =>
    clearRecent.mutate(undefined, {
      onSuccess: () => {
        focusAfterRemoveRef.current = 0;
      },
    });

  // 추천은 실패하면 영역을 숨김(null), 받는 중 undefined
  const recommendedList: readonly RecommendedBunch[] | null | undefined = recommended.isError
    ? null
    : recommended.data;
  const resultItems = results.data?.pages.flatMap((page) => page.items);

  // 지금 화면이 쓰는 요청이 이용 제한으로 거절됐는지. 받아 둔 목록이 있어도 제한이 먼저(그 밖의 실패는 받아 둔 목록을 둠)
  const suspended = query
    ? isBunchSuspendedError(results.error)
    : isBunchSuspendedError(recent.error) || isBunchSuspendedError(recommended.error);

  const view: BunchSearchView = (() => {
    // 내 프로필을 못 받으면 명의를 몰라 아무것도 받지 않으므로 다시 받기를 보임
    if (loadFailed(meQuery)) return { kind: 'failed', onRetry: () => void meQuery.refetch() };
    // 안내 창은 route의 CurrentBunchGate가 띄움. 창이 뜨지 않거나 닫힌 뒤(제한 해제) 다시 받을 수 있게 재시도를 둠
    if (suspended) {
      return {
        kind: 'suspended',
        onRetry: () => {
          if (query) void results.refetch();
          // 검색 중에도 함께 거절된 최근 검색·추천을 다시 받음(검색어를 지우면 보임)
          if (recent.isError) void recent.refetch();
          if (recommended.isError) void recommended.refetch();
        },
      };
    }
    if (!query) {
      // 최근 검색이 실패하면 영역을 숨김(빈 목록과 같게)
      return {
        kind: 'idle',
        recent: recent.isError ? [] : recentItems,
        recommended: recommendedList,
      };
    }
    if (resultItems === undefined) {
      return results.isError
        ? { kind: 'failed', onRetry: () => void results.refetch() }
        : { kind: 'loading' };
    }
    if (resultItems.length === 0) return { kind: 'empty', recommended: recommendedList };
    return {
      kind: 'results',
      bunches: resultItems,
      query,
      more: {
        hasNextPage: results.hasNextPage,
        isFetching: results.isFetching,
        isFetchingNextPage: results.isFetchingNextPage,
        isFetchNextPageError: results.isFetchNextPageError,
        fetchNextPage: results.fetchNextPage,
        pageCount: results.data?.pages.length ?? 0,
      },
    };
  })();

  // 프로필에서 돌아오면 결과 목록 스크롤을 되돌림(useScrollInHistory, 결과가 그려진 뒤)
  useScrollInHistory(listRef, view.kind === 'results');

  const announcement = (() => {
    // 이전 결과를 둔 채 새로 받는 동안은 검색 중이라고 알림(새 결과가 오면 개수가 같아도 문구가 바뀌어 다시 읽힘)
    if (results.isPlaceholderData && (view.kind === 'results' || view.kind === 'empty')) {
      return text.searching;
    }
    switch (view.kind) {
      case 'loading':
        return text.searching;
      case 'empty':
        return text.emptyTitle;
      case 'suspended':
        return text.suspendedTitle;
      case 'results':
        return text.resultCount(view.bunches.length, results.hasNextPage);
      default:
        // 실패는 배너(role="alert")가 알림
        return '';
    }
  })();

  return (
    <BunchSearchScreen
      view={view}
      input={input}
      fieldRef={fieldRef}
      listRef={listRef}
      titleRef={titleRef}
      announcement={announcement}
      onInputChange={handleInputChange}
      onCompositionStart={() => {
        composingRef.current = true;
      }}
      onCompositionEnd={handleCompositionEnd}
      onSubmit={handleSubmit}
      onClear={handleClear}
      onListTouchMove={dismissKeyboard}
      onBack={() => backOr(links.feed)}
      onOpenRecent={(bunch) => openBunch(bunch.id, { current: bunch.id === viewerId, save: false })}
      onRemoveRecent={removeRecent}
      onClearRecent={clearAllRecent}
      onOpenRecommended={(bunch: RecommendedBunch) =>
        openBunch(bunch.id, { current: bunch.id === viewerId, save: false })
      }
      onOpenResult={(bunch: SearchResultBunch) =>
        openBunch(bunch.id, { current: bunch.isCurrent, save: !bunch.isCurrent })
      }
      follow={{
        isPending: followControls.isPending,
        statusOf: followControls.statusOf,
        onToggle: followControls.toggle,
      }}
      followAnnouncement={followControls.announcement}
    />
  );
}
