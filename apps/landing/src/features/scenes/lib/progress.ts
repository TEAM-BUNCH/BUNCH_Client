import gsap from 'gsap';

export const easeInOut = gsap.parseEase('power2.inOut');
export const easeInOutSoft = gsap.parseEase('power1.inOut');
export const easeOut = gsap.parseEase('power2.out');
export const clamp = gsap.utils.clamp(0, 1);
export const mix = (from: number, to: number, progress: number) => from + (to - from) * progress;

/** `from`~`until` 사이에서 지금 시각이 얼마나 지났는지(0~1) */
export const getProgress = (step: number, from: number, until: number) =>
  clamp((step - from) / (until - from));
