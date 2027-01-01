import type { ApiContract } from '@app/api-core';
import type { components } from '@app/api-core/generated';
import { z } from 'zod';
import { toDomainId } from '@/shared/api/client/ids';
import { FOLLOW_STATUS, type FollowState } from '@/shared/lib/followStatus';
import { isSafeImageUrl } from '@/shared/lib/image/safeImageUrl';
import { CHARACTER_TYPES, defaultBunchImage } from '@/shared/lib/profile/bunchProfile';
import type {
  RecentSearchBunch,
  RecommendedBunch,
  SearchResultBunch,
  SearchResultPage,
} from '../lib/types';

// Swagger `BunchSocialCard`(번치 줄 공통)
const bunchCardSchema = z.object({
  id: z.number().int().positive(),
  name: z.string(),
  imageUrl: z.string().nullish(),
  characterType: z.enum(CHARACTER_TYPES),
  visibility: z.enum(['PUBLIC', 'PRIVATE']),
});
type BunchCard = z.infer<typeof bunchCardSchema>;

const followStateSchema = z.enum(['NONE', 'REQUESTED', 'FOLLOWING']);

/** `GET /bunches/search` 한 쪽(Swagger `BunchSocialPageBunchSearchItem`). 팔로우 상태는 지금 번치 기준, 소속 번치가 없으면 모두 NONE */
export const searchPageSchema = z.object({
  items: z.array(
    z.object({
      bunch: bunchCardSchema,
      introduction: z.string(),
      followState: followStateSchema,
      followId: z.number().int().positive().nullish(),
      current: z.boolean(),
    }),
  ),
  page: z.number().int(),
  size: z.number().int(),
  totalElements: z.number().int(),
  hasNext: z.boolean(),
}) satisfies z.ZodType<ApiContract<components['schemas']['BunchSocialPageBunchSearchItem']>>;

/** `GET /bunches/recent-searches`(Swagger `RecentBunchSearchList`): 최근에 누른 순, 최대 10개 */
export const recentSearchesSchema = z.object({
  items: z.array(z.object({ bunch: bunchCardSchema, introduction: z.string() })),
}) satisfies z.ZodType<ApiContract<components['schemas']['RecentBunchSearchList']>>;

const reasonSchema = z.object({
  type: z.enum(['FOLLOWED_BY_ONE', 'FOLLOWED_BY_MANY', 'MEMBER_IN', 'RECENT_BUNDLE']),
  message: z.string(),
  bunchName: z.string().nullish(),
  count: z.number().int().nullish(),
  nickname: z.string().nullish(),
});

/** `GET /bunches/recommendations`(Swagger `RecommendedBunchList`): 서버가 정한 순서, 최대 3개 */
export const recommendationsSchema = z.object({
  items: z.array(
    z.object({
      bunch: bunchCardSchema,
      introduction: z.string(),
      followState: followStateSchema,
      followId: z.number().int().positive().nullish(),
      reason: reasonSchema,
    }),
  ),
}) satisfies z.ZodType<ApiContract<components['schemas']['RecommendedBunchList']>>;

const bunchBase = (bunch: BunchCard) => ({
  id: toDomainId(bunch.id),
  name: bunch.name,
  imageSrc:
    bunch.imageUrl && isSafeImageUrl(bunch.imageUrl)
      ? bunch.imageUrl
      : defaultBunchImage(bunch.characterType),
  isPrivate: bunch.visibility === 'PRIVATE',
});

const followOf = (followState: FollowState, followId: number | null | undefined) => ({
  followStatus: FOLLOW_STATUS[followState],
  followId: followId == null ? undefined : toDomainId(followId),
});

export const toSearchResultPage = (page: z.infer<typeof searchPageSchema>): SearchResultPage => ({
  hasNext: page.hasNext,
  items: page.items.map((item): SearchResultBunch => ({
    ...bunchBase(item.bunch),
    ...followOf(item.followState, item.followId),
    introduction: item.introduction,
    isCurrent: item.current,
  })),
});

export const toRecentSearches = (data: z.infer<typeof recentSearchesSchema>): RecentSearchBunch[] =>
  data.items.map((item) => ({ ...bunchBase(item.bunch), introduction: item.introduction }));

/**
 * 추천 이유 문장(6.4.3). 서버 값으로 화면 문구를 만들고, 필요한 값이 빠졌으면 서버 `message`를 씀
 */
const reasonText = (reason: z.infer<typeof reasonSchema>) => {
  switch (reason.type) {
    case 'FOLLOWED_BY_ONE':
      return reason.bunchName ? `${reason.bunchName} 번치가 팔로우해요` : reason.message;
    case 'FOLLOWED_BY_MANY':
      return reason.count ? `팔로우한 번치 ${reason.count}곳이 팔로우해요` : reason.message;
    case 'MEMBER_IN':
      return reason.nickname ? `${reason.nickname}님이 속한 번치예요` : reason.message;
    case 'RECENT_BUNDLE':
      return '최근에 새 번들을 올렸어요';
  }
};

export const toRecommendedBunches = (
  data: z.infer<typeof recommendationsSchema>,
): RecommendedBunch[] =>
  data.items.map((item) => ({
    ...bunchBase(item.bunch),
    ...followOf(item.followState, item.followId),
    reason: reasonText(item.reason),
  }));
