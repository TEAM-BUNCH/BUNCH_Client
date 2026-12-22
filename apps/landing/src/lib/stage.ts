export type StageLayout = 'desktop' | 'mobile';

/** 시안 좌표를 화면 길이로 바꾸는 CSS 값(`globals.css`의 --stage-px) */
export const stagePx = (value: number) => `calc(${value} * var(--stage-px))`;
