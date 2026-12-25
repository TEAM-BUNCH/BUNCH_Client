import { z } from 'zod';
import { bffApi, requestData } from '@/shared/api/client/bffApi';
import { SUSPENSION_REASON_TEXT, type SuspensionReason } from '../constants/suspension';

const reasons = Object.keys(SUSPENSION_REASON_TEXT) as [SuspensionReason, ...SuspensionReason[]];

// 두 시각은 UTC ISO-8601(Z). 기간제 endsAt은 시작일을 1일째로 센 N일째 23:59:59(KST), 영구는 null
const suspensionSchema = z
  .object({
    type: z.enum(['TEMPORARY', 'PERMANENT']),
    reason: z.enum(reasons),
    startedAt: z.iso.datetime({ offset: true }),
    endsAt: z.iso.datetime({ offset: true }).nullable(),
  })
  .refine((value) => (value.type === 'PERMANENT') === (value.endsAt === null), {
    message: '영구 제한만 종료 일시가 없어야 합니다.',
  });

// 제한 중이 아니면 `data: null`. 생성 타입이 들어오면 `satisfies`로 묶음
// 계약 미연결: 생성 타입에 아직 없는 엔드포인트(서버 dev 응답 기준, BUNCH_Server#325)
const mySuspensionSchema = suspensionSchema.nullable();

export type MemberSuspension =
  | { type: 'TEMPORARY'; reason: SuspensionReason; startedAt: string; endsAt: string }
  | { type: 'PERMANENT'; reason: SuspensionReason; startedAt: string };

const toSuspension = (value: z.infer<typeof suspensionSchema>): MemberSuspension =>
  value.type === 'TEMPORARY' && value.endsAt !== null
    ? { type: 'TEMPORARY', reason: value.reason, startedAt: value.startedAt, endsAt: value.endsAt }
    : { type: 'PERMANENT', reason: value.reason, startedAt: value.startedAt };

/**
 * 내 이용 제한 정보(`GET /api/v1/members/me/suspension`). 제한 중이 아니면 null(서버 `data: null`)
 * 실패는 `ApiError`로 던짐(서버의 제한 정보 조회 실패는 503 `AUTH_018`)
 */
export const getMySuspension = async (signal?: AbortSignal): Promise<MemberSuspension | null> => {
  const data = await requestData(
    bffApi.get('members/me/suspension', { signal: signal ?? null }),
    mySuspensionSchema,
    'member suspension',
  );
  return data === null ? null : toSuspension(data);
};
