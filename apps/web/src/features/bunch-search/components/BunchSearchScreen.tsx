'use client';

import type { ChangeEvent, CompositionEvent, RefObject } from 'react';
import { Button, GraphicNoResultInversedIcon, Header, SearchField } from '@app/design-system';
import { ErrorBanner } from '@app/design-system/web';
import { HeaderBackButton } from '@/shared/components/layout/HeaderBackButton';
import { PageShell } from '@/shared/components/layout/PageShell';
import { ProfileListSkeleton } from '@/shared/components/skeleton/ProfileRowSkeleton';
import type { RecentSearchBunch, RecommendedBunch, SearchResultBunch } from '../lib/types';
import type { FollowControls } from './SearchFollowButton';
import { BUNCH_SEARCH_MESSAGES as text } from '../constants/messages';
import { RecentSearchList } from './RecentSearchList';
import { RecommendedBunchList } from './RecommendedBunchList';
import { SearchMessage } from './SearchMessage';
import { SearchResultList, type SearchMoreState } from './SearchResultList';

/**
 * 화면 상태. 검색어가 없으면 `idle`(최근 검색·추천), 있으면 받는 중·실패·이용 제한(지금 번치)·결과 없음·결과
 * 목록이 `undefined`면 받는 중, 추천이 `null`이면 실패라 영역을 숨김
 */
export type BunchSearchView =
  | {
      kind: 'idle';
      recent: readonly RecentSearchBunch[] | undefined;
      recommended: readonly RecommendedBunch[] | null | undefined;
    }
  | { kind: 'loading' }
  | { kind: 'failed'; onRetry: () => void }
  | { kind: 'suspended'; onRetry: () => void }
  | { kind: 'empty'; recommended: readonly RecommendedBunch[] | null | undefined }
  | {
      kind: 'results';
      bunches: readonly SearchResultBunch[];
      /** 결과를 받은 검색어(이름에서 일치하는 글자를 굵게) */
      query: string;
      more: SearchMoreState;
    };

type BunchSearchScreenProps = {
  view: BunchSearchView;
  /** 검색창 글자 */
  input: string;
  /** 검색창을 감싼 요소(초점 옮기기·키보드 내리기의 기준) */
  fieldRef: RefObject<HTMLDivElement | null>;
  /** 결과 목록(스크롤 복원 기준) */
  listRef: RefObject<HTMLUListElement | null>;
  /** 화면 제목(초점을 받을 요소가 사라질 때 옮겨 갈 곳) */
  titleRef: RefObject<HTMLHeadingElement | null>;
  /** 화면에 없는 상태 안내(스크린 리더 전용) */
  announcement: string;
  onInputChange: (_event: ChangeEvent<HTMLInputElement>) => void;
  onCompositionStart: () => void;
  onCompositionEnd: (_event: CompositionEvent<HTMLInputElement>) => void;
  /** 키보드의 검색 버튼 */
  onSubmit: () => void;
  onClear: () => void;
  /** 목록을 손가락으로 끌 때(키보드 내리기) */
  onListTouchMove: () => void;
  onBack: () => void;
  onOpenRecent: (_bunch: RecentSearchBunch) => void;
  onRemoveRecent: (_bunch: RecentSearchBunch) => void;
  onClearRecent: () => void;
  onOpenRecommended: (_bunch: RecommendedBunch) => void;
  onOpenResult: (_bunch: SearchResultBunch) => void;
  /** 결과·추천 줄의 팔로우 버튼 */
  follow: FollowControls;
  /** 팔로우 결과 중 화면에 없는 안내(비공개 번치 요청, 스크린 리더 전용) */
  followAnnouncement: string;
};

const LIST_SKELETON = (
  <ProfileListSkeleton variant="plain" meta count={3} className="px-padding-p8" />
);

/**
 * 번치 검색(기능명세서 6.4, Figma 번치 검색 2·3·5·6·10)
 * 헤더·실패 배너·검색창은 위에 고정하고 아래만 스크롤. 들어올 때 키보드를 올리지 않음(검색창에 자동 초점 없음)
 */
export function BunchSearchScreen({
  view,
  input,
  fieldRef,
  listRef,
  titleRef,
  announcement,
  onInputChange,
  onCompositionStart,
  onCompositionEnd,
  onSubmit,
  onClear,
  onListTouchMove,
  onBack,
  onOpenRecent,
  onRemoveRecent,
  onClearRecent,
  onOpenRecommended,
  onOpenResult,
  follow,
  followAnnouncement,
}: BunchSearchScreenProps) {
  const recommendedSection = (
    title: string,
    recommended: readonly RecommendedBunch[] | null | undefined,
  ) => {
    // 받는 중은 자리만, 비었거나 실패면 영역을 숨김(6.4.3)
    if (recommended === undefined) return LIST_SKELETON;
    if (!recommended?.length) return null;
    return (
      <RecommendedBunchList
        title={title}
        bunches={recommended}
        onOpenBunch={onOpenRecommended}
        follow={follow}
      />
    );
  };

  const header = (
    <>
      <Header leading={<HeaderBackButton onClick={onBack} />} />
      {view.kind === 'failed' ? (
        <ErrorBanner actionLabel={text.retry} onActionClick={view.onRetry}>
          {text.failedBanner}
        </ErrorBanner>
      ) : null}
      <div ref={fieldRef} className="px-padding-p8 pt-s6">
        {/* 지우기 버튼은 SearchField가 그리고 누르면 검색창으로 초점을 돌려 줌(키보드 유지) */}
        <SearchField
          value={input}
          onChange={onInputChange}
          onCompositionStart={onCompositionStart}
          onCompositionEnd={onCompositionEnd}
          onSearch={onSubmit}
          onClear={onClear}
          clearLabel={text.clearInput}
          inputLabel={text.inputLabel}
          placeholder={text.placeholder}
          autoComplete="off"
        />
      </div>
    </>
  );

  const body = (() => {
    switch (view.kind) {
      case 'idle':
        return (
          <div className="gap-s13 pt-s10 pb-s10 flex flex-col">
            {view.recent === undefined ? (
              LIST_SKELETON
            ) : view.recent.length > 0 ? (
              <RecentSearchList
                bunches={view.recent}
                onOpenBunch={onOpenRecent}
                onRemove={onRemoveRecent}
                onClearAll={onClearRecent}
              />
            ) : null}
            {recommendedSection(text.recommendTitle, view.recommended)}
          </div>
        );
      case 'loading':
        return <div className="pt-s10">{LIST_SKELETON}</div>;
      case 'failed':
        return (
          <div className="pb-s18 flex flex-1 items-center justify-center">
            <SearchMessage title={text.failedTitle} description={text.failedDescription} />
          </div>
        );
      case 'suspended':
        return (
          <div className="gap-s8 pb-s18 flex flex-1 flex-col items-center justify-center">
            <SearchMessage title={text.suspendedTitle} />
            <Button
              variant="tertiary"
              size="md"
              onClick={() => {
                // 다시 받는 동안 버튼이 사라지므로 초점을 제목으로
                titleRef.current?.focus();
                view.onRetry();
              }}
            >
              {text.retry}
            </Button>
          </div>
        );
      case 'empty':
        return (
          <div className="pt-s18 pb-s10 flex flex-col">
            <SearchMessage
              graphic={<GraphicNoResultInversedIcon />}
              title={text.emptyTitle}
              description={text.emptyDescription}
            />
            {view.recommended?.length ? (
              <>
                <div aria-hidden="true" className="bg-surface-secondary my-s13 h-2" />
                {recommendedSection(text.emptyRecommendTitle, view.recommended)}
              </>
            ) : null}
          </div>
        );
      case 'results':
        return (
          <div className="pt-s10 pb-s10">
            <h2 className="sr-only">{text.resultsTitle}</h2>
            <SearchResultList
              bunches={view.bunches}
              query={view.query}
              more={view.more}
              listRef={listRef}
              onOpenBunch={onOpenResult}
              follow={follow}
            />
          </div>
        );
    }
  })();

  return (
    <PageShell header={header}>
      {/* 목록을 끌면 키보드를 내림(6.4.4). 화면 크기는 PageShell 본문이 정함 */}
      <div className="flex min-h-full flex-col" onTouchMove={onListTouchMove}>
        <h1 ref={titleRef} tabIndex={-1} className="sr-only">
          {text.pageTitle}
        </h1>
        <p role="status" className="sr-only">
          {announcement}
        </p>
        {/* 검색 상태 안내와 섞이지 않게 따로 둠(검색 결과가 바뀌어도 팔로우 결과를 덮지 않게) */}
        <p role="status" className="sr-only">
          {followAnnouncement}
        </p>
        <div className="flex flex-1 flex-col">{body}</div>
      </div>
    </PageShell>
  );
}
