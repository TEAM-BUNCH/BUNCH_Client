// @generated — run `pnpm icons:build` to update
import type { ComponentProps } from 'react';
import type { IconProps } from '../types';

const Shape = (props: ComponentProps<'svg'>) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width={72}
    height={72}
    fill="none"
    viewBox="0 0 72 72"
    {...props}
  >
    <rect width={72} height={72} fill="#fff" rx={20} />
    <path
      fill="#E1E2E5"
      d="M24 12h4v4h-4zM28 12h4v4h-4zM32 12h4v4h-4zM36 12h4v4h-4zM16 16h4v4h-4zM20 16h4v4h-4zM40 16h4v4h-4zM44 16h4v4h-4zM16 20h4v4h-4zM44 20h4v4h-4zM12 24h4v4h-4zM24 24h4v4h-4zM36 24h4v4h-4zM48 24h4v4h-4zM12 28h4v4h-4zM28 28h4v4h-4zM32 28h4v4h-4zM48 28h4v4h-4zM12 32h4v4h-4zM28 32h4v4h-4zM32 32h4v4h-4zM48 32h4v4h-4zM12 36h4v4h-4zM24 36h4v4h-4zM36 36h4v4h-4zM48 36h4v4h-4zM16 40h4v4h-4zM44 40h4v4h-4zM16 44h4v4h-4zM20 44h4v4h-4zM40 44h4v4h-4zM44 44h4v4h-4zM24 48h4v4h-4zM28 48h4v4h-4zM32 48h4v4h-4zM36 48h4v4h-4zM48 48h4v4h-4zM52 48h4v4h-4zM48 52h4v4h-4zM52 52h4v4h-4zM56 52h4v4h-4zM52 56h4v4h-4zM56 56h4v4h-4z"
    />
  </svg>
);

const GraphicNoResultInversedIcon = ({
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledby,
  ...props
}: Omit<IconProps, 'size'>) => {
  const hasAccessibleName = Boolean(ariaLabel?.trim() || ariaLabelledby?.trim());
  return (
    <Shape
      aria-hidden={hasAccessibleName ? undefined : true}
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledby}
      focusable={false}
      role={hasAccessibleName ? 'img' : undefined}
      {...props}
    />
  );
};
export default GraphicNoResultInversedIcon;
