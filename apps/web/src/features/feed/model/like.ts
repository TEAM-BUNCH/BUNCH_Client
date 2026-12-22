import type { ApiContract } from '@app/api-core';
import type { components } from '@app/api-core/generated';
import { z } from 'zod';

/** `PUT·DELETE /bundles/{bundleId}/like` 응답(Swagger `SocialLikeResponse`, 명세 011·012) */
export const likeResponseSchema = z.object({
  bundleId: z.number().int().positive(),
  // 바꾼 뒤 서버의 지금 번치(화면 명의와 다르면 번치가 바뀐 것)
  currentBunchId: z.number().int().positive().nullish(),
  likedByCurrentBunch: z.boolean(),
  likeCount: z.number().int().nonnegative(),
}) satisfies z.ZodType<ApiContract<components['schemas']['SocialLikeResponse']>>;
export type LikeResponse = z.infer<typeof likeResponseSchema>;

/**
 * `PUT·DELETE /feed/advertisements/{advertisementId}/like` 응답(BUNCH SPOT 좋아요, 6.1.5 로직 6, IMP-001)
 * 계약 미연결: 서버 API가 아직 없어 번들 좋아요 응답과 같은 모양으로 둔 가짜 서버 기준(docs/workflows/mock-server-backend-gaps.md)
 */
export const adLikeResponseSchema = z.object({
  advertisementId: z.number().int().positive(),
  currentBunchId: z.number().int().positive().nullish(),
  likedByCurrentBunch: z.boolean(),
  likeCount: z.number().int().nonnegative(),
});
export type AdLikeResponse = z.infer<typeof adLikeResponseSchema>;
