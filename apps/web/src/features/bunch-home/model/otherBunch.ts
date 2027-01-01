import type { ApiContract } from '@app/api-core';
import type { components } from '@app/api-core/generated';
import { z } from 'zod';
import { apiErrorCode, apiErrorStatus } from '@/shared/api/client/errorStatus';
import { toDomainId } from '@/shared/api/client/ids';
import { isSafeImageUrl } from '@/shared/lib/image/safeImageUrl';
import { defaultBunchImage } from '@/shared/lib/profile/bunchProfile';
import type { OtherBunch } from '../lib/types';
import type { Home, publishedBundlesPageSchema } from './bunchHome';

const followStateSchema = z.enum(['NONE', 'REQUESTED', 'FOLLOWING']);

/** `PUT /bunches/{viewerId}/following/{targetId}` 응답 */
export const followResultSchema = z.object({
  followState: followStateSchema,
  followId: z.number().int().positive().nullish(),
}) satisfies z.ZodType<ApiContract<components['schemas']['FollowResult']>>;

/** `DELETE /bunches/{viewerId}/following/{targetId}?followId=` 응답 */
export const followCancellationSchema = z.object({
  followState: followStateSchema,
  cancelled: followStateSchema,
}) satisfies z.ZodType<ApiContract<components['schemas']['FollowCancellationResult']>>;

/** 다른 번치 프로필 화면이 쓰는 모양(멤버 명단·처음 팔로우 상태는 따로) */
export type OtherBunchProfile = Omit<OtherBunch, 'followStatus'>;

/** 홈 응답의 팔로우 관계 ID(화면 모양) */
export const followIdOf = (home: Home | undefined) =>
  home?.followId ? toDomainId(home.followId) : undefined;

/** 어느 쪽이든 차단 관계라 볼 수 없음(404, 차단 방향은 알 수 없음) */
export const BLOCKED_BUNCH_CODE = 'BUNCH_009';
export const isBlockedBunchError = (error: unknown) => apiErrorCode(error) === BLOCKED_BUNCH_CODE;

/** 삭제되거나 없는 번치(404 `BUNCH_014`). 차단이 아닌 404는 모두 삭제로 봄(들어오는 길이 모두 실제 번치 링크) */
export const isDeletedBunchError = (error: unknown) =>
  apiErrorStatus(error) === 404 && !isBlockedBunchError(error);

/** 번들·목록 응답의 삭제 판단. 다른 이유의 404일 수 있어 서버가 삭제라고 답한 것만 봄 */
export const isDeletedBunchContentError = (error: unknown) => apiErrorCode(error) === 'BUNCH_014';

const safeImage = (url: string | null | undefined, fallback: string) =>
  url && isSafeImageUrl(url) ? url : fallback;

/** 다른 번치의 홈·공개 번들 응답을 프로필 모양으로. 번들을 볼 수 없으면 번들은 빈 목록 */
export const toOtherBunchProfile = (
  home: Home,
  published: Pick<z.infer<typeof publishedBundlesPageSchema>, 'items'> | undefined,
): OtherBunchProfile => {
  const fallback = defaultBunchImage(home.bunch.characterType);
  return {
    id: toDomainId(home.bunch.id),
    name: home.bunch.name,
    imageSrc: safeImage(home.bunch.imageUrl, fallback),
    characterType: home.bunch.characterType,
    stage: home.stage,
    description: home.bunch.introduction ?? '',
    isPrivate: home.bunch.visibility === 'PRIVATE',
    followerCount: home.followerCount,
    followingCount: home.followingCount,
    memberCount: home.memberCount,
    completedBundles: (published?.items ?? []).map((bundle) => ({
      id: toDomainId(bundle.id),
      title: bundle.title,
      coverSrc: safeImage(bundle.coverImageUrl, fallback),
    })),
  };
};
