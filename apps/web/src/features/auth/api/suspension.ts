import { z } from 'zod';
import { bffApi, requestData } from '@/shared/api/client/bffApi';
import { SUSPENSION_REASON_TEXT, type SuspensionReason } from '../constants/suspension';

const reasons = Object.keys(SUSPENSION_REASON_TEXT) as [SuspensionReason, ...SuspensionReason[]];

const reason = z.enum(reasons);
const startedAt = z.iso.datetime({ offset: true });

// 두 시각은 UTC ISO-8601(Z). 기간제 endsAt은 시작일을 1일째로 센 N일째 23:59:59(KST), 영구는 null
// type에 따라 endsAt 모양이 갈림(영구 ⇔ endsAt null을 검사와 타입이 함께 보장)
const suspensionSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('TEMPORARY'),
    reason,
    startedAt,
    endsAt: z.iso.datetime({ offset: true }),
  }),
  z.object({ type: z.literal('PERMANENT'), reason, startedAt, endsAt: z.null() }),
]);

// 제한 중이 아니면 `data: null`. 생성 타입이 들어오면 `satisfies`로 묶음
// 계약 미연결: 생성 타입에 아직 없는 엔드포인트(서버 dev 응답 기준, BUNCH_Server#325)
const mySuspensionSchema = suspensionSchema.nullable();

export type MemberSuspension = z.infer<typeof suspensionSchema>;

/**
 * 내 이용 제한 정보(`GET /api/v1/members/me/suspension`). 제한 중이 아니면 null(서버 `data: null`)
 * 실패는 `ApiError`로 던짐(서버의 제한 정보 조회 실패는 503 `AUTH_018`)
 */
export const getMySuspension = (signal?: AbortSignal): Promise<MemberSuspension | null> =>
  requestData(
    bffApi.get('members/me/suspension', { signal: signal ?? null }),
    mySuspensionSchema,
    'member suspension',
  );
