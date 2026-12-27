/**
 * 폰과 사진, 05의 영상 박스는 처음 그리는 순간 브라우저가 준비하느라 수백 ms 멈춤.
 * 화면이 멈춰 있는 구간(1.15~2)에서 보이지 않을 만큼 옅게 미리 그려, 나타날 때의 끊김을 줄임
 */
export const PREPAINT = { until: 1.95, opacity: 0.004 };

/** 장면 묶음마다 미리 그리기를 시작하는 시각. 한 프레임에 다 그리면 모바일 첫 방문에서 1초 넘게 멈춤 */
export const PREPAINT_FROM = { phone: 1.3, video: 1.4, steps: 1.5, people: 1.6 };
