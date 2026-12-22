import type { z } from 'zod';
import { toast } from '@app/design-system';
import { type InfiniteData, useMutation, useQueryClient } from '@tanstack/react-query';
import { useRef } from 'react';
import { isWireId, toDomainId } from '@/shared/api/client/ids';
import type { advertisementSchema, FeedPage } from '../model/feed';
import { hideAd, pinAd, recordAdClick, recordAdImpression } from '../api/advertisement';
import { unpinPlace } from '../api/kok';
import { FEED_MESSAGES } from '../constants/messages';
import { markAdHidden } from '../lib/hiddenAds';
import { feedKeys } from './keys';
import { isAlreadyUnpinned, KOK_KEY, KOK_SCOPE, refreshKoksWhenIdle } from './kok';

export type AdKokVariables = { adId: string; viewerId: string | null } & (
  | { pin: true }
  | { pin: false; pinId: number }
);

type AdKok = { pinned: boolean; pinId: number | null };
type AdResponse = z.infer<typeof advertisementSchema>;

// 같은 광고가 여러 자리에 와서 그 광고의 모든 자리를 함께 바꿈
const patchAd = (data: InfiniteData<FeedPage> | undefined, adId: string, next: Partial<AdKok>) =>
  data && {
    ...data,
    pages: data.pages.map((page) => ({
      ...page,
      items: page.items.map((item) =>
        'advertisement' in item && toDomainId(item.advertisement.id) === adId
          ? { ...item, advertisement: { ...item.advertisement, ...next } }
          : item,
      ),
    })),
  };

const readAd = (data: InfiniteData<FeedPage> | undefined, adId: string): AdKok | undefined =>
  data?.pages
    .flatMap((page) => page.items)
    .flatMap((item) =>
      'advertisement' in item && toDomainId(item.advertisement.id) === adId
        ? [{ pinned: item.advertisement.pinned, pinId: item.advertisement.pinId ?? null }]
        : [],
    )[0];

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

/**
 * 광고 숨기기(명세 023). 성공하면 앱이 켜져 있는 동안 기억(화면을 떠난 뒤 성공해도), 실패하면 공통 토스트
 * 받아 둔 BUNCH SPOT 상세도 지움(숨긴 스팟을 상세로 다시 열면 옛 내용 대신 서버의 「볼 수 없음」을 받게)
 */
export const useHideAdMutation = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: hideAd,
    onSuccess: (_data, adId) => {
      markAdHidden(adId);
      queryClient.removeQueries({ queryKey: feedKeys.spotAll(adId) });
    },
    meta: { errorMessage: FEED_MESSAGES.actionFailed },
  });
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
