export const STAGE_QUERY = {
  desktop: '(min-width: 900px) and (min-aspect-ratio: 11/10)',
  reducedMotion: '(prefers-reduced-motion: reduce)',
  touch: '(pointer: coarse)',
} as const;
