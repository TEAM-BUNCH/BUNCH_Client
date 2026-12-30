import type { MockBunch } from '../db/types';

/** 지금 걸린 번치 이용 제한. 서버처럼 `endsAt`이 지나면 풀린 것으로 보고, `endsAt`이 없으면 계속 제한 */
export const activeBunchSuspension = (bunch: MockBunch | undefined) => {
  const suspension = bunch?.suspension;
  if (suspension?.endsAt && Date.parse(suspension.endsAt) <= Date.now()) return undefined;
  return suspension;
};
