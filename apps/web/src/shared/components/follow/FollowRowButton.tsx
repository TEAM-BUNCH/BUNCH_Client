import { Button, cn } from '@app/design-system';
import type { FollowStatus } from '@/shared/lib/followStatus';

const LABELS: Readonly<Record<FollowStatus, string>> = {
  none: '팔로우',
  following: '팔로잉',
  requested: '요청됨',
};
// 「팔로잉」·「요청됨」은 상태 이름이라, 누르면 취소된다는 동작을 이름에 덧붙임
const ACTIONS: Readonly<Record<FollowStatus, string>> = {
  none: '',
  following: ', 누르면 팔로우 취소',
  requested: ', 누르면 요청 취소',
};

type FollowRowButtonProps = {
  /** 줄의 번치 이름. 목록에 같은 글자의 버튼이 반복되어 이름에 붙여 구분 */
  bunchName: string;
  status: FollowStatus;
  /** 보내는 중(누르면 부르는 쪽이 무시). 초점을 잃지 않게 disabled는 쓰지 않고 흐리게만 */
  busy?: boolean;
  /** 「팔로잉」·「요청됨」이 확인 시트를 여는지(번치 검색). 아니면 누르면 바로 취소(팔로워 목록·멤버 프로필) */
  opensSheet?: boolean;
  onClick: () => void;
};

/**
 * 번치 줄의 팔로우 버튼(팔로워·팔로잉 목록 5.11.1, 멤버 프로필 6.3.3, 번치 검색 6.4.5가 같은 버튼)
 * Figma SolidButton 32: 팔로우는 진한 바탕, 팔로잉·요청됨은 회색 바탕
 */
export function FollowRowButton({
  bunchName,
  status,
  busy = false,
  opensSheet = false,
  onClick,
}: FollowRowButtonProps) {
  return (
    <Button
      size="sm"
      variant={status === 'none' ? 'primary' : 'secondarySubtle'}
      aria-label={`${bunchName} ${LABELS[status]}${ACTIONS[status]}`}
      aria-haspopup={opensSheet && status !== 'none' ? 'dialog' : undefined}
      aria-busy={busy || undefined}
      className={cn('transition-opacity', busy && 'opacity-60')}
      onClick={onClick}
    >
      {LABELS[status]}
    </Button>
  );
}
