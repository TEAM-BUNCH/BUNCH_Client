import gsap from 'gsap';
import type { StageLayout } from '@/lib/stageLayout';
import { PREPAINT, PREPAINT_FROM } from '@/constants/prepaint';
import { easeInOut, easeOut } from '@/lib/progress';
import { PEOPLE_PHASE, peopleStep } from '../09-people/peopleLayout';
import { DAILY_PHASE, DAILY_STEP, DESKTOP_BAR_TURN } from './dailyLayout';

const { enter, reveal, arrive, end } = DAILY_STEP;
const hold = end - arrive;
const turnAt = arrive + hold * DAILY_PHASE.turn.from;
const turnLength = hold * DAILY_PHASE.turn.length;

// 프로토타입 값(시안 px). `rise`는 아래에서 올라오는 거리, `height`는 움직이는 틀의 높이
const MOTION: Record<
  StageLayout,
  { rise: number; height: number; phoneRise: number; phoneHeight: number }
> = {
  desktop: { rise: 1103, height: 900, phoneRise: 60, phoneHeight: 445 },
  mobile: { rise: 1032, height: 812, phoneRise: 50, phoneHeight: 390 },
};
const COPY_RISE = 14;
// 09가 들어오며 08이 사라지는 구간
const [fadeFrom, fadeUntil] = PEOPLE_PHASE.dailyFade.map(peopleStep) as [number, number];
// 시안에서 지금 단계가 아닌 문구의 투명도
const DIM = 0.4;

// 나타날 때: 투명도는 곡선을 두 번, 위치는 부드럽게 멈추는 곡선을 따름(프로토타입 계산식)
const showEase = (time: number) => easeInOut(easeInOut(time));
const riseEase = (time: number) => easeOut(easeInOut(time));
type Ease = (time: number) => number;
// 모바일은 문구와 폰 모두 앞 절반에 01이 사라지고 뒤 절반에 02가 나타남(겹치지 않음)
const firstHalfOut = (time: number) => 1 - easeInOut(1 - time * time);
const firstHalfSink = (time: number) => 1 - easeOut(1 - time * time);
const secondHalfIn = (time: number) => easeInOut(1 - (1 - time) ** 2);
const secondHalfRise = (time: number) => easeOut(1 - (1 - time) ** 2);

// 01 폰이 사라지고 02 폰이 나타나는 시각과 곡선. PC는 두 폰이 함께 바뀜
const PHONE_TURN: Record<
  StageLayout,
  {
    outLength: number;
    inAt: number;
    inLength: number;
    hide: Ease;
    sink: Ease;
    show: Ease;
    rise: Ease;
  }
> = {
  desktop: {
    outLength: turnLength,
    inAt: turnAt,
    inLength: turnLength,
    hide: (time) => 1 - easeInOut(1 - easeInOut(time)),
    sink: (time) => 1 - easeOut(1 - easeInOut(time)),
    show: showEase,
    rise: riseEase,
  },
  mobile: {
    outLength: turnLength / 2,
    inAt: turnAt + turnLength / 2,
    inLength: turnLength / 2,
    hide: firstHalfOut,
    sink: firstHalfSink,
    show: secondHalfIn,
    rise: secondHalfRise,
  },
};

/** 08 일상. 아래에서 올라와 멈춘 뒤 진행 바가 차며 01 피드에서 02 콕으로 넘어감 */
export function createDailyTimeline(root: HTMLElement, layout: StageLayout) {
  const find = (name: string) => [...root.querySelectorAll(`[data-daily="${name}"]`)];
  const { rise, height, phoneRise, phoneHeight } = MOTION[layout];
  const [firstPhone, secondPhone] = find('phone');
  const [firstBar, secondBar] = find('bar');
  const phoneOffset = (phoneRise / phoneHeight) * 100;
  const turn = PHONE_TURN[layout];

  const timeline = gsap
    .timeline({ defaults: { ease: 'none' } })
    // 숨길 때도 opacity만 써서 06·07처럼 보조기술은 늘 읽음. 폰이 처음 나타날 때 멈추지 않도록 화면이 멈춰 있는 구간에서 옅게 미리 그려 둠
    .set(find('scene'), { opacity: PREPAINT.opacity, yPercent: 0 }, PREPAINT_FROM.steps)
    .set(find('phone'), { opacity: 1, yPercent: 0 }, PREPAINT_FROM.steps)
    .set(find('scene'), { opacity: 0, yPercent: (rise / height) * 100 }, PREPAINT.until)
    .set(find('phone'), { opacity: 0, yPercent: phoneOffset }, PREPAINT.until)
    .set(find('scene'), { opacity: 1 }, enter)
    .fromTo(
      find('scene'),
      { yPercent: (rise / height) * 100 },
      { yPercent: 0, duration: arrive - enter, immediateRender: false },
      enter,
    )
    .fromTo(
      find('scene'),
      { opacity: 1 },
      { opacity: 0, duration: fadeUntil - fadeFrom, ease: easeInOut, immediateRender: false },
      fadeFrom,
    )
    .fromTo(
      firstBar ?? [],
      { scaleX: 0 },
      { scaleX: 0.35, duration: arrive - reveal, ease: easeInOut },
      reveal,
    )
    .to(firstBar ?? [], { scaleX: 1, duration: hold * DAILY_PHASE.firstBar }, arrive)
    .fromTo(
      secondBar ?? [],
      { scaleX: 0 },
      { scaleX: 1, duration: hold * DAILY_PHASE.secondBar.length },
      arrive + hold * DAILY_PHASE.secondBar.from,
    )
    .fromTo(
      firstPhone ?? [],
      { opacity: 0, yPercent: phoneOffset },
      { opacity: 1, duration: arrive - reveal, ease: showEase, immediateRender: false },
      reveal,
    )
    .fromTo(
      firstPhone ?? [],
      { yPercent: phoneOffset },
      { yPercent: 0, duration: arrive - reveal, ease: riseEase, immediateRender: false },
      reveal,
    )
    .to(firstPhone ?? [], { opacity: 0, duration: turn.outLength, ease: turn.hide }, turnAt)
    .to(
      firstPhone ?? [],
      { yPercent: phoneOffset, duration: turn.outLength, ease: turn.sink },
      turnAt,
    )
    .fromTo(
      secondPhone ?? [],
      { opacity: 0 },
      { opacity: 1, duration: turn.inLength, ease: turn.show, immediateRender: false },
      turn.inAt,
    )
    .fromTo(
      secondPhone ?? [],
      { yPercent: phoneOffset },
      { yPercent: 0, duration: turn.inLength, ease: turn.rise, immediateRender: false },
      turn.inAt,
    );

  return layout === 'desktop' ? addDesktopCopy(timeline, find) : addMobileCopy(timeline, find);
}

type Find = (name: string) => Element[];

/** PC: 두 문구가 나란히 있고 지금 단계만 또렷하며 설명이 보임. 진행 바도 지금 단계의 폰 끝에 맞춤 */
function addDesktopCopy(timeline: gsap.core.Timeline, find: Find) {
  const [firstHead, secondHead] = find('head');
  const [firstText, secondText] = find('text');
  const [firstTrack, secondTrack] = find('track');

  return timeline
    .fromTo(
      firstTrack ?? [],
      { scaleX: 1 },
      { scaleX: DESKTOP_BAR_TURN.firstScale, duration: turnLength, ease: easeInOut },
      turnAt,
    )
    .fromTo(
      secondTrack ?? [],
      { xPercent: 0 },
      { xPercent: DESKTOP_BAR_TURN.secondShift, duration: turnLength, ease: easeInOut },
      turnAt,
    )
    .set(secondHead ?? [], { opacity: DIM }, 0)
    .set([firstText, secondText].filter(Boolean), { opacity: 0, y: COPY_RISE }, 0)
    .fromTo(
      firstText ?? [],
      { opacity: 0, y: COPY_RISE },
      { opacity: 1, y: 0, duration: arrive - reveal, ease: easeInOut, immediateRender: false },
      reveal,
    )
    .to(
      firstText ?? [],
      { opacity: 0, y: COPY_RISE, duration: turnLength, ease: easeInOut },
      turnAt,
    )
    .to(firstHead ?? [], { opacity: DIM, duration: turnLength, ease: easeInOut }, turnAt)
    .fromTo(
      secondHead ?? [],
      { opacity: DIM },
      { opacity: 1, duration: turnLength, ease: easeInOut, immediateRender: false },
      turnAt,
    )
    .fromTo(
      secondText ?? [],
      { opacity: 0, y: COPY_RISE },
      { opacity: 1, y: 0, duration: turnLength, ease: easeInOut, immediateRender: false },
      turnAt,
    );
}

/** 모바일: 한 자리에서 01이 아래로 사라진 뒤 02가 아래에서 올라옴 */
function addMobileCopy(timeline: gsap.core.Timeline, find: Find) {
  const [firstCopy, secondCopy] = find('copy');
  const half = turnLength / 2;

  return timeline
    .set([firstCopy, secondCopy].filter(Boolean), { opacity: 0, y: COPY_RISE }, 0)
    .fromTo(
      firstCopy ?? [],
      { opacity: 0, y: COPY_RISE },
      { opacity: 1, y: 0, duration: arrive - reveal, ease: easeInOut, immediateRender: false },
      reveal,
    )
    .to(firstCopy ?? [], { opacity: 0, y: COPY_RISE, duration: half, ease: firstHalfOut }, turnAt)
    .fromTo(
      secondCopy ?? [],
      { opacity: 0, y: COPY_RISE },
      { opacity: 1, y: 0, duration: half, ease: secondHalfIn, immediateRender: false },
      turnAt + half,
    );
}
