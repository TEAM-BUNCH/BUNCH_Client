import { type QueryClient, useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { toDomainId } from '@/shared/api/client/ids';
import { hideAd } from '../api/advertisement';
import { FEED_MESSAGES } from '../constants/messages';
import { markAdHidden, readHiddenAds } from '../lib/hiddenAds';
import { dropFeedItems } from './feed';
import { feedKeys } from './keys';

/**
 * 받아 둔 피드 쪽에서 그 광고의 모든 자리를 뺌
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
  dropFeedItems(
    client,
    (item) => 'advertisement' in item && toDomainId(item.advertisement.id) === adId,
  );
  if (wasFetching) void client.invalidateQueries(lists);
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
