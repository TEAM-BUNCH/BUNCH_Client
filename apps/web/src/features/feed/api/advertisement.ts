import { z } from 'zod';
import { bffApi, requestData } from '@/shared/api/client/bffApi';
import { requireWireId } from '@/shared/api/client/ids';
import { advertisementSchema } from '../model/feed';
import { kokSchema } from '../model/kok';
import { adLikeResponseSchema } from '../model/like';

/** BUNCH SPOT 상세(명세 024 광고 조회, 6.1.8). 노출이 끝났거나 숨긴 광고는 404 */
export const getAd = (adId: string, signal?: AbortSignal) =>
  requestData(
    bffApi.get(`feed/advertisements/${requireWireId(adId, 'invalid advertisement')}`, {
      signal: signal ?? null,
    }),
    advertisementSchema,
    'advertisement',
  );

/** 광고 장소 콕하기(명세 022). 이미 콕한 장소면 그 콕을 돌려줌. 취소는 번들 장소와 같은 콕 취소(명세 009) */
export const pinAd = (adId: string) =>
  requestData(
    bffApi.put(`feed/advertisements/${requireWireId(adId, 'invalid advertisement')}/pin`),
    kokSchema,
    'pin advertisement',
  );

const adLikePath = (adId: string) =>
  `feed/advertisements/${requireWireId(adId, 'invalid advertisement')}/like`;

/** 지금 번치 명의로 광고 좋아요를 켜거나 끔(6.1.5 로직 6). 같은 요청을 반복해도 결과가 같음. 서버 API가 없어 가짜 서버 경로 */
export const setAdLike = (adId: string, liked: boolean) =>
  requestData(
    liked ? bffApi.put(adLikePath(adId)) : bffApi.delete(adLikePath(adId)),
    adLikeResponseSchema,
    liked ? 'like advertisement' : 'unlike advertisement',
  );

/** 광고 숨기기(명세 023, 사용자 단위). 숨긴 광고는 서버가 피드에서 뺌 */
export const hideAd = async (adId: string) => {
  await requestData(
    bffApi.put(`feed/advertisements/${requireWireId(adId, 'invalid advertisement')}/hide`),
    z.null().optional(),
    'hide advertisement',
  );
};

const recordAd = async (adId: string, kind: 'impressions' | 'clicks') => {
  await requestData(
    // 클릭은 바로 상세로 넘어가고 노출도 화면을 떠나는 순간 보낼 수 있어, 페이지를 떠나도 요청이 끊기지 않게(keepalive)
    bffApi.post(`feed/advertisements/${requireWireId(adId, 'invalid advertisement')}/${kind}`, {
      keepalive: true,
    }),
    z.null().optional(),
    `record advertisement ${kind}`,
  );
};

/** 번치 스팟 노출 1회 기록(API 명세 「번치 스팟 노출 기록」, 서버는 호출마다 1회로 셈) */
export const recordAdImpression = (adId: string) => recordAd(adId, 'impressions');

/** 번치 스팟 사진 클릭 1회 기록(API 명세 「번치 스팟 사진 클릭 기록」, 카드를 눌러 상세로 갈 때, 상세를 꺼 둔 동안은 외부 링크를 열 때. 셀 시점은 기획 확인 중) */
export const recordAdClick = (adId: string) => recordAd(adId, 'clicks');
