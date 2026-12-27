// @generated — run `pnpm icons:build` to update
import type { IconProps } from '../types';
import Large from './LineMemberPlusLargeIcon';
import Medium from './LineMemberPlusMediumIcon';
import Small from './LineMemberPlusSmallIcon';

const SIZES = { sm: Small, md: Medium, lg: Large };
const LineMemberPlusIcon = ({ size = 'md', ...props }: IconProps) => {
  const Icon = SIZES[size];
  return <Icon {...props} />;
};
export default LineMemberPlusIcon;
