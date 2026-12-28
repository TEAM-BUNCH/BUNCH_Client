import type { FollowStatus } from '@/shared/lib/followStatus';
import { FollowRowButton } from '@/shared/components/follow/FollowRowButton';
import type { FollowableBunch } from '../lib/types';

export type FollowControls = {
  isPending: (_bunch: FollowableBunch) => boolean;
  statusOf: (_bunch: FollowableBunch) => FollowStatus;
  onToggle: (_bunch: FollowableBunch) => void;
};

export function SearchFollowButton({
  bunch,
  follow,
}: {
  bunch: FollowableBunch;
  follow: FollowControls;
}) {
  return (
    <FollowRowButton
      bunchName={bunch.name}
      status={follow.statusOf(bunch)}
      busy={follow.isPending(bunch)}
      opensSheet
      onClick={() => follow.onToggle(bunch)}
    />
  );
}
