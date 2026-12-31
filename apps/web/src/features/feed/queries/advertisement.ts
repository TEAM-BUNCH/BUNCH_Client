import type { z } from 'zod';
import { isApiError } from '@app/api-core';
import { toast } from '@app/design-system';
import {
  type InfiniteData,
  type QueryClient,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { isWireId, toDomainId } from '@/shared/api/client/ids';
import { readField } from '@/shared/lib/readField';
import { sharedKeys } from '@/shared/query/keys';
import type { advertisementSchema, FeedPage } from '../model/feed';
import { hideAd, pinAd, recordAdClick, recordAdImpression, setAdLike } from '../api/advertisement';
import { unpinPlace } from '../api/kok';
import { FEED_MESSAGES } from '../constants/messages';
import { markAdHidden, readHiddenAds } from '../lib/hiddenAds';
import { toggledLike, type LikeState } from '../lib/likeCache';
import { feedKeys } from './keys';
import { isAlreadyUnpinned, KOK_KEY, KOK_SCOPE, refreshKoksWhenIdle } from './kok';

export type AdKokVariables = { adId: string; viewerId: string | null } & (
  | { pin: true }
  | { pin: false; pinId: number }
);

type AdKok = { pinned: boolean; pinId: number | null };
type AdResponse = z.infer<typeof advertisementSchema>;

type AdPatch = Partial<AdResponse> | ((_ad: AdResponse) => Partial<AdResponse>);
const applyPatch = (ad: AdResponse, next: AdPatch) => ({
  ...ad,
  ...(typeof next === 'function' ? next(ad) : next),
});

// 같은 광고가 여러 자리에 와서 그 광고의 모든 자리를 함께 바꿈
const patchAd = (data: InfiniteData<FeedPage> | undefined, adId: string, next: AdPatch) =>
  data && {
    ...data,
    pages: data.pages.map((page) => ({
      ...page,
      items: page.items.map((item) =>
        'advertisement' in item && toDomainId(item.advertisement.id) === adId
          ? { ...item, advertisement: applyPatch(item.advertisement, next) }
          : item,
      ),
    })),
  };

/**
 * 받아 둔 피드 쪽에서 그 광고의 모든 자리를 뺌(번들 dropFromFeed와 같은 방식)
 * 받는 중이던 피드는 숨기기 전 목록일 수 있어 멈추고, 뺀 뒤 다시 받음(늦게 온 옛 목록이 카드를 되살리지 않게)
 * 연결이 끊겨 보류된(paused) 피드도 함께 멈추므로 다시 받음(`isFetching`은 보류를 세지 않음)
 */
const dropAdFromFeed = async (client: QueryClient, adId: string) => {
  const lists = { queryKey: feedKeys.lists() };
  const wasFetching = client
    .getQueryCache()
    .findAll(lists)
    .some((query) => query.state.fetchStatus !== 'idle');
  // 멈추면 받기 전 값으로 돌아가므로 다 멈춘 뒤에 뺌
  await client.cancelQueries(lists);
  client.setQueriesData<InfiniteData<FeedPage>>(
    lists,
    (data) =>
      data && {
        ...data,
        pages: data.pages.map((page) => ({
          ...page,
          items: page.items.filter(
            (item) => !('advertisement' in item && toDomainId(item.advertisement.id) === adId),
          ),
        })),
      },
  );
  if (wasFetching) void client.invalidateQueries(lists);
};

const feedAdOf = (data: InfiniteData<FeedPage> | undefined, adId: string) =>
  data?.pages
    .flatMap((page) => page.items)
    .flatMap((item) =>
      'advertisement' in item && toDomainId(item.advertisement.id) === adId
        ? [item.advertisement]
        : [],
    )[0];

const readAd = (data: InfiniteData<FeedPage> | undefined, adId: string): AdKok | undefined => {
  const ad = feedAdOf(data, adId);
  return ad && { pinned: ad.pinned, pinId: ad.pinId ?? null };
};

/**
 * 광고 장소 콕하기·콕 취소(명세 022·009). 누르면 피드 캐시와 BUNCH SPOT 상세 캐시의 그 광고를 함께 바로 바꾸고, 실패하면 각 캐시를 제 값으로 되돌리고 알림
 * 상세에서 바꾼 값이 돌아간 피드 카드에도 보임(6.1.8 상세 동작 6)
 * 다른 멤버가 이미 뺀 콕의 취소는 뺀 상태로 맞추고 알리지 않음(그래서 공통 토스트 대신 여기서 띄움, 화면을 떠난 뒤 실패해도 알림)
 * 번들 장소 콕과 같은 차례로 하나씩 보내고, 마지막 요청이 끝나면 번들 시트의 콕 여부를 다시 받음(같은 장소가 번들에도 있음)
 * ponytail: 번들 시트에서 같은 장소를 콕해도 광고 카드는 피드를 다시 받을 때 맞춰짐(낡은 콕 ID 취소는 404라 알리지 않고 맞춤)
 */
export const useAdKokMutation = () => {
  const queryClient = useQueryClient();
  const writeFeed = (vars: AdKokVariables, adId: string, next: Partial<AdKok>) =>
    queryClient.setQueryData<InfiniteData<FeedPage>>(feedKeys.list(vars.viewerId), (data) =>
      patchAd(data, adId, next),
    );
  const writeSpot = (vars: AdKokVariables, adId: string, next: Partial<AdKok>) =>
    queryClient.setQueryData<AdResponse>(
      feedKeys.spot(adId, vars.viewerId),
      (data) => data && { ...data, ...next },
    );
  const write = (vars: AdKokVariables, adId: string, next: Partial<AdKok>) => {
    writeFeed(vars, adId, next);
    writeSpot(vars, adId, next);
  };
  const readSpot = (vars: AdKokVariables): AdKok | undefined => {
    const data = queryClient.getQueryData<AdResponse>(feedKeys.spot(vars.adId, vars.viewerId));
    return data && { pinned: data.pinned, pinId: data.pinId ?? null };
  };
  return useMutation({
    mutationKey: KOK_KEY,
    scope: KOK_SCOPE,
    // 성공하면 그 광고의 콕 ID(취소면 null)
    mutationFn: async (vars: AdKokVariables): Promise<number | null> => {
      if (!isWireId(vars.adId)) throw new Error('invalid advertisement');
      if (vars.pin) return (await pinAd(vars.adId)).id;
      await unpinPlace(vars.pinId);
      return null;
    },
    onMutate: (vars) => {
      const { adId } = vars;
      // 피드 받기는 취소하지 않음(다음 쪽 받기를 끊지 않게, 다시 받으면 서버 값으로 맞춰짐)
      // 상세는 한 건이라 진입 때 다시 받는 중이면 멈춤(늦게 온 옛 값이 바꾼 값을 덮지 않게)
      // 멈춘 받기는 콕이 끝난 뒤 다시 받음(사진·소개글 등 나머지가 옛 캐시로 남지 않게, PR #887 리뷰). 받는 중이 아니었으면 더 받지 않음
      const spotKey = feedKeys.spot(adId, vars.viewerId);
      const spotWasFetching = queryClient.isFetching({ queryKey: spotKey, exact: true }) > 0;
      void queryClient.cancelQueries({ queryKey: spotKey, exact: true });
      // 되돌릴 값은 캐시마다 따로: 상세는 진입 때 새로 받아 피드보다 새 값일 수 있음(피드 값으로 덮으면 콕 ID를 잃음, PR #887 리뷰)
      const previousFeed = readAd(
        queryClient.getQueryData<InfiniteData<FeedPage>>(feedKeys.list(vars.viewerId)),
        adId,
      );
      const previousSpot = readSpot(vars);
      // 취소는 콕 ID도 비움(옛 ID로 다시 취소하지 못하게)
      write(vars, adId, vars.pin ? { pinned: true } : { pinned: false, pinId: null });
      return { previousFeed, previousSpot, adId, spotWasFetching };
    },
    onError: (error, vars, context) => {
      const gone = isAlreadyUnpinned(error, vars);
      if (!gone) toast(FEED_MESSAGES.actionFailed);
      if (!context) return;
      if (gone) {
        write(vars, context.adId, { pinned: false, pinId: null });
        return;
      }
      if (context.previousFeed) writeFeed(vars, context.adId, context.previousFeed);
      if (context.previousSpot) writeSpot(vars, context.adId, context.previousSpot);
    },
    onSuccess: (pinId, vars, context) => {
      // 그사이 다시 받은 값이 덮었어도 이 요청의 결과로 확정(취소면 콕 ID도 비움)
      write(
        vars,
        context.adId,
        pinId === null ? { pinned: false, pinId: null } : { pinned: true, pinId },
      );
    },
    onSettled: (_data, _error, vars, context) => {
      if (context?.spotWasFetching) {
        void queryClient.invalidateQueries({
          queryKey: feedKeys.spot(vars.adId, vars.viewerId),
          exact: true,
        });
      }
      return refreshKoksWhenIdle(queryClient, vars.viewerId);
    },
  });
};

/** viewerId: 누른 시점의 화면 명의(요청 중 명의가 바뀌어도 그 요청의 캐시만 다룸) */
export type AdLikeVariables = { adId: string; liked: boolean; viewerId: string | null };
// 캐시마다 되돌릴 값(피드 카드와 상세가 어긋나 있어도 각자 누르기 전 값으로)
type AdLikeBase = { feed: LikeState | undefined; spot: LikeState | undefined };

const AD_LIKE_KEY = ['ad-like'] as const;
// 같은 scope의 요청은 순서대로 하나씩 보냄(연타해도 서버에 마지막 누른 값이 남음, 번들 좋아요와 같음)
const AD_LIKE_SCOPE = { id: 'ad-like' };
// 연달아 누르는 동안 되돌릴 기준(첫 요청 직전 값, 앞선 요청이 성공하면 그 응답)을 명의·광고마다 보관
const confirmedAdLikes = new Map<string, AdLikeBase>();
// 연달아 누른 요청 중 하나라도 상세를 받는 중에 멈췄으면, 마지막 요청이 끝난 뒤 한 번 다시 받음(앞 요청 끝에 받으면 뒤에 누른 값을 옛 값이 덮음)
const refetchSpotAfterLikes = new Set<string>();

const adLikeKey = ({ viewerId, adId }: AdLikeVariables) => `${viewerId ?? '-'}:${adId}`;
const likeStateOf = (ad: AdResponse): LikeState => ({
  likedByCurrentBunch: ad.likedByCurrentBunch ?? false,
  likeCount: ad.likeCount ?? 0,
});
const likeOfAd = (ad: AdResponse | undefined) => ad && likeStateOf(ad);

/**
 * BUNCH SPOT 좋아요(지금 번치 명의, 6.1.5 상세 6·로직 6, 6.1.8 상세 동작 7). 누르면 피드 캐시(같은 광고의 모든 자리)와 상세 캐시를 함께 바로 바꾸고 서버에 보냄
 * 마지막 요청이 실패하면 캐시마다 기준값으로 되돌리고 공통 토스트(`meta.errorMessage`), 앞선 결과는 뒤에 누른 값을 덮지 않음(번들 좋아요 useBundleLikeMutation과 같은 규칙)
 * 응답 값으로 확정해 같은 번치의 다른 멤버가 그사이 누른 값에도 맞춤. 누를 때 받는 중이던 피드·상세는 멈추고, 피드는 다시 받지 않음. 상세는 누를 때 받던 중이었거나 마지막 요청이 끝날 때 받는 중이면(요청 중에 새로 시작한 받기는 멈추고) 마지막 요청 뒤 다시 받음
 */
export const useAdLikeMutation = () => {
  const queryClient = useQueryClient();
  const feedKey = (vars: AdLikeVariables) => feedKeys.list(vars.viewerId);
  const spotKey = (vars: AdLikeVariables) => feedKeys.spot(vars.adId, vars.viewerId);
  const writeFeed = (vars: AdLikeVariables, next: AdPatch) =>
    queryClient.setQueryData<InfiniteData<FeedPage>>(feedKey(vars), (data) =>
      patchAd(data, vars.adId, next),
    );
  const writeSpot = (vars: AdLikeVariables, next: AdPatch) =>
    queryClient.setQueryData<AdResponse>(spotKey(vars), (data) => data && applyPatch(data, next));
  const write = (vars: AdLikeVariables, next: AdPatch) => {
    writeFeed(vars, next);
    writeSpot(vars, next);
  };
  const read = (vars: AdLikeVariables): AdLikeBase => ({
    feed: likeOfAd(
      feedAdOf(queryClient.getQueryData<InfiniteData<FeedPage>>(feedKey(vars)), vars.adId),
    ),
    spot: likeOfAd(queryClient.getQueryData<AdResponse>(spotKey(vars))),
  });
  // 같은 명의·광고로 아직 끝나지 않은 요청 수(이 요청 포함)
  const pendingFor = (vars: AdLikeVariables) =>
    queryClient.isMutating({
      mutationKey: AD_LIKE_KEY,
      predicate: (mutation) => {
        const other = mutation.state.variables;
        return (
          readField(other, 'adId') === vars.adId && readField(other, 'viewerId') === vars.viewerId
        );
      },
    });
  const invalidateViewer = (vars: AdLikeVariables) => {
    void queryClient.invalidateQueries({ queryKey: sharedKeys.me() });
    void queryClient.invalidateQueries({ queryKey: feedKeys.lists() });
    void queryClient.invalidateQueries({ queryKey: feedKeys.spotAll(vars.adId) });
  };

  return useMutation({
    mutationKey: AD_LIKE_KEY,
    scope: AD_LIKE_SCOPE,
    mutationFn: ({ adId, liked }: AdLikeVariables) => setAdLike(adId, liked),
    meta: { errorMessage: FEED_MESSAGES.likeFailed },
    onMutate: (vars) => {
      // 누르기 전에 시작한 피드·상세 받기를 멈춤(늦게 온 옛 값이 바꾼 값을 덮지 않게, 번들 좋아요 useBundleLikeMutation과 같음)
      // 멈춘 받기는 그 자리에서 이전 캐시로 돌아가 바로 아래 낙관적 값이 덮이지 않음. 다음 쪽 받기도 멈추며, 다시 스크롤 끝에 닿으면 받음
      // 상세를 받는 중이었으면 마지막 요청이 끝난 뒤 다시 받음(사진·소개글 등 나머지가 옛 캐시로 남지 않게)
      if (queryClient.isFetching({ queryKey: spotKey(vars), exact: true }) > 0) {
        refetchSpotAfterLikes.add(adLikeKey(vars));
      }
      void queryClient.cancelQueries({ queryKey: feedKey(vars), exact: true });
      void queryClient.cancelQueries({ queryKey: spotKey(vars), exact: true });
      // 연달아 누른 첫 요청이면 누르기 전 값을 되돌릴 기준으로 남김
      if (!confirmedAdLikes.has(adLikeKey(vars))) confirmedAdLikes.set(adLikeKey(vars), read(vars));
      write(vars, (ad) => toggledLike(likeStateOf(ad), vars.liked));
    },
    onError: (error, vars) => {
      if (pendingFor(vars) > 1) return;
      const base = confirmedAdLikes.get(adLikeKey(vars));
      confirmedAdLikes.delete(adLikeKey(vars));
      if (base?.feed) writeFeed(vars, base.feed);
      if (base?.spot) writeSpot(vars, base.spot);
      // 노출 종료·숨김·번치 상태(403·404·409)는 화면의 전제가 낡은 것이라 명의·피드·상세를 다시 받음(상세는 「볼 수 없음」이면 떠남)
      if (isApiError(error) && [403, 404, 409].includes(error.status ?? 0)) invalidateViewer(vars);
    },
    onSuccess: (saved, vars) => {
      const pending = pendingFor(vars);
      const like = { likedByCurrentBunch: saved.likedByCurrentBunch, likeCount: saved.likeCount };
      // 뒤 요청이 남았으면 화면은 그대로 두고, 그 요청이 실패할 때 되돌릴 기준만 이 응답으로
      if (pending > 1) {
        confirmedAdLikes.set(adLikeKey(vars), { feed: like, spot: like });
        return;
      }
      confirmedAdLikes.delete(adLikeKey(vars));
      write(vars, like);
    },
    onSettled: (_data, _error, vars) => {
      if (pendingFor(vars) > 1) return;
      const stopped = refetchSpotAfterLikes.delete(adLikeKey(vars));
      // 요청 중에 새로 시작한 상세 받기(누른 뒤 상세에 들어감, 카드에 닿아 미리 받기 등)는 좋아요 반영 전 값일 수 있어 멈추고 다시 받음
      const fetchingNow = queryClient.isFetching({ queryKey: spotKey(vars), exact: true }) > 0;
      if (!stopped && !fetchingNow) return;
      // 상세 화면이 없는 미리 받기도 멈추고 다시 받음('all'). 들어갈 때는 받은 지 1초 안이면 다시 받지 않아 옛 값이 남을 수 있어서
      void queryClient.invalidateQueries({
        queryKey: spotKey(vars),
        exact: true,
        refetchType: 'all',
      });
    },
  });
};

/**
 * 광고 숨기기(명세 023). 성공하면 앱이 켜져 있는 동안 기억(화면을 떠난 뒤 성공해도), 실패하면 공통 토스트
 * 받아 둔 BUNCH SPOT 상세도 지움(숨긴 스팟을 상세로 다시 열면 옛 내용 대신 서버의 「볼 수 없음」을 받게)
 * 떠 있는 상세는 지우지 않음: 지우면 떠나기 전에 다시 받아 「볼 수 없는 내용」 안내가 겹침. 그 화면이 떠날 때 비움(`useForgetHiddenSpot`)
 * `dropCard`: 받아 둔 피드에서도 카드를 뺌(응답 전에 상세를 떠나 이미 그려진 피드에서도 빠지게)
 */
export const useHideAdMutation = ({ dropCard }: { dropCard: boolean }) => {
  const queryClient = useQueryClient();
  return useMutation({
    // 연결이 끊겨 있어도 보류하지 않고 바로 실패로 끝냄(보류되면 숨기는 중 덮개가 상세를 계속 막음)
    networkMode: 'always',
    mutationFn: hideAd,
    onSuccess: async (_data, adId) => {
      markAdHidden(adId);
      queryClient.removeQueries({ queryKey: feedKeys.spotAll(adId), type: 'inactive' });
      if (dropCard) await dropAdFromFeed(queryClient, adId);
    },
    meta: { errorMessage: FEED_MESSAGES.actionFailed },
  });
};

/** 상세가 떠날 때 그 스팟이 숨겨졌으면 상세 캐시를 비움(이 화면이 아니라 카드나 먼저 연 상세에서 숨겼어도) */
export const useForgetHiddenSpot = (adId: string) => {
  const queryClient = useQueryClient();
  useEffect(
    () => () => {
      if (readHiddenAds().has(adId)) {
        queryClient.removeQueries({ queryKey: feedKeys.spotAll(adId) });
      }
    },
    [queryClient, adId],
  );
};

/**
 * 번치 스팟 노출·사진 클릭(카드를 눌러 상세로 감) 기록. 사용자 동작이 아니라 실패해도 알리거나 다시 보내지 않음(errorMessage 없음)
 * 서버는 호출마다 1회로 세서, 노출은 이 hook을 쓰는 피드 화면에 머무는 동안 광고마다 한 번만 보냄(같은 광고가 여러 자리에 와도)
 */
export const useAdRecords = () => {
  const seenAds = useRef(new Set<string>());
  const impression = useMutation({ mutationFn: recordAdImpression });
  const click = useMutation({ mutationFn: recordAdClick });
  return {
    seen: (adId: string) => {
      if (seenAds.current.has(adId)) return;
      seenAds.current.add(adId);
      impression.mutate(adId);
    },
    clicked: (adId: string) => click.mutate(adId),
  };
};
