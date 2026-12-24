import type { ApiContract } from '@app/api-core';
import type { components } from '@app/api-core/generated';
import { z } from 'zod';
import { toDomainId } from '@/shared/api/client/ids';
import { isSafeImageUrl } from '@/shared/lib/image/safeImageUrl';
import { defaultBunchImage } from '@/shared/lib/profile/bunchProfile';
import type {
  RecentSearchBunch,
  RecommendedBunch,
  SearchFollowStatus,
  SearchResultBunch,
  SearchResultPage,
} from '../lib/types';

// Swagger `BunchSocialCard`(번치 줄 공통)
const bunchCardSchema = z.object({
  id: z.number().int().positive(),
  name: z.string(),
  imageUrl: z.string().nullish(),
  characterType: z.enum(['TYPE_1', 'TYPE_2', 'TYPE_3', 'TYPE_4']),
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

// 아래 둘은 머지되어 생성 타입이 생기면 `satisfies`로 묶음(docs/workflows/mock-server-backend-gaps.md)

/** `GET /bunches/recent-searches`: 최근에 누른 순, 최대 10개 */
// 계약 미연결: 서버 PR TEAM-BUNCH/BUNCH_Server#336 머지 전이라 Swagger·생성 타입에 아직 없음
export const recentSearchesSchema = z.object({
  items: z.array(z.object({ bunch: bunchCardSchema, introduction: z.string().nullish() })),
});

const reasonSchema = z.object({
  type: z.enum(['FOLLOWED_BY_ONE', 'FOLLOWED_BY_MANY', 'MEMBER_IN', 'RECENT_BUNDLE']),
  message: z.string().nullish(),
  bunchName: z.string().nullish(),
  count: z.number().int().nullish(),
  nickname: z.string().nullish(),
});

/** `GET /bunches/recommendations`: 서버가 정한 순서, 최대 3개 */
// 계약 미연결: 서버 PR TEAM-BUNCH/BUNCH_Server#336 머지 전이라 Swagger·생성 타입에 아직 없음
export const recommendationsSchema = z.object({
  items: z.array(
    z.object({
      bunch: bunchCardSchema,
      introduction: z.string().nullish(),
      followState: followStateSchema,
      followId: z.number().int().positive().nullish(),
      reason: reasonSchema,
    }),
  ),
});

const FOLLOW_STATUS: Record<z.infer<typeof followStateSchema>, SearchFollowStatus> = {
  NONE: 'none',
  REQUESTED: 'requested',
  FOLLOWING: 'following',
};

const bunchBase = (bunch: BunchCard) => ({
  id: toDomainId(bunch.id),
  name: bunch.name,
  imageSrc:
    bunch.imageUrl && isSafeImageUrl(bunch.imageUrl)
      ? bunch.imageUrl
      : defaultBunchImage(bunch.characterType),
  isPrivate: bunch.visibility === 'PRIVATE',
});

const followOf = (
  state: z.infer<typeof followStateSchema>,
  followId: number | null | undefined,
) => ({
  followStatus: FOLLOW_STATUS[state],
  followId: followId == null ? undefined : toDomainId(followId),
});

export const toSearchResultPage = (page: z.infer<typeof searchPageSchema>): SearchResultPage => ({
  hasNext: page.hasNext,
  items: page.items.map((item): SearchResultBunch => ({
    ...bunchBase(item.bunch),
    introduction: item.introduction,
    ...followOf(item.followState, item.followId),
    isCurrent: item.current,
  })),
});

export const toRecentSearches = (data: z.infer<typeof recentSearchesSchema>): RecentSearchBunch[] =>
  data.items.map((item) => ({ ...bunchBase(item.bunch), introduction: item.introduction ?? '' }));

/**
 * 추천 이유 문장(6.4.3). 서버 값으로 화면 문구를 만들고, 필요한 값이 빠졌으면 서버 `message`를 씀
 * 둘 다 없으면 빈 글자(이유 줄 없이 이름만)
 */
const reasonText = (reason: z.infer<typeof reasonSchema>) => {
  const fallback = reason.message ?? '';
  switch (reason.type) {
    case 'FOLLOWED_BY_ONE':
      return reason.bunchName ? `${reason.bunchName} 번치가 팔로우해요` : fallback;
    case 'FOLLOWED_BY_MANY':
      return reason.count ? `팔로우한 번치 ${reason.count}곳이 팔로우해요` : fallback;
    case 'MEMBER_IN':
      return reason.nickname ? `${reason.nickname}님이 속한 번치예요` : fallback;
    case 'RECENT_BUNDLE':
      return '최근에 새 번들을 올렸어요';
  }
};

export const toRecommendedBunches = (
  data: z.infer<typeof recommendationsSchema>,
): RecommendedBunch[] =>
  data.items.map((item) => ({
    ...bunchBase(item.bunch),
    reason: reasonText(item.reason),
    ...followOf(item.followState, item.followId),
  }));
