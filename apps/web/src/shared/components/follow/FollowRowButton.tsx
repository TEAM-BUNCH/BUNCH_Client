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
  /** 「팔로잉」·「요청됨」을 누르면 확인 시트가 열리는지(`aria-haspopup`) */
  opensSheet?: boolean;
  onClick: () => void;
};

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
