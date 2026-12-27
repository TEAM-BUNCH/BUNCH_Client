import gsap from 'gsap';
import type { StageLayout } from '@/lib/stageLayout';
import { PREPAINT, PREPAINT_FROM } from '@/constants/prepaint';
import { GRID } from '../01-intro/gridLayout';
import { STRIP_STEP } from './cardStrip';
import { getFeedCardRect } from './carouselLayout';

// 01 사진이 피드 카드 자리에 닿는 시각과, 닿기 전 사진이 폰 화면으로 넘어가는 길이(사진 이동 0.9의 30%)
const LAND = 4.4;
const ABSORB = 0.27;

/** 02 손·캐러셀로 넘어가는 움직임. 카드의 흐름은 `useCardStrip`이 맡음 */
export function createCarouselTimeline(root: HTMLElement, layout: StageLayout) {
  const photo = root.querySelector('[data-intro="photo"]');
  const grid = root.querySelector('[data-intro="grid"]');
  const phone = root.querySelector('[data-carousel="phone"]');
  const { x, y, size } = GRID[layout].photo.end;
  const card = getFeedCardRect(layout);
  const scale = card.width / size;

  return (
    gsap
      .timeline({ defaults: { ease: 'power2.inOut' } })
      .to(grid, { autoAlpha: 0, duration: 0.4, ease: 'none' }, 3.5)
      .to(
        photo,
        {
          scale,
          xPercent: ((card.x + card.width / 2 - (x + size / 2)) / size) * 100,
          yPercent: ((card.y + card.height / 2 - (y + size / 2)) / size) * 100,
          '--photo-scale': scale,
          '--photo-radius': card.radius,
          '--photo-crop': 0,
          '--lift': 0,
          // 폰이 자리 잡는 시각(4.4)에 함께 도착
          duration: 0.9,
        },
        3.5,
      )
      // 피드 카드의 사진 칸은 검게 두었다가, 01 사진이 거의 닿는 마지막 30%에 사진이 사라지는 만큼 채움(03 팝 카드와 같은 방식).
      // 글자는 도착한 뒤에 띄움
      // 피드 카드는 가까워질 때 그려져 지금은 없으므로 폰 층의 변수로 내려보냄(042의 inherits: false 예외)
      .fromTo(
        phone,
        { '--feed-photo': 0 },
        { '--feed-photo': 1, duration: ABSORB, ease: 'none' },
        LAND - ABSORB,
      )
      .fromTo(phone, { '--feed-text': 0 }, { '--feed-text': 1, duration: 0.15, ease: 'none' }, LAND)
      // 옅게 미리 그리는 동안은 피드 사진과 글자도 켜서 4.4에 처음 그리며 멈추지 않게 함
      .set(
        phone,
        { autoAlpha: PREPAINT.opacity, '--feed-photo': 1, '--feed-text': 1 },
        PREPAINT_FROM.phone,
      )
      .set(phone, { autoAlpha: 0, '--feed-photo': 0, '--feed-text': 0 }, PREPAINT.until)
      // 아래 320px에서 등장(시안 높이 900 기준 비율)
      .fromTo(
        phone,
        { autoAlpha: 0, yPercent: (320 / 900) * 100 },
        { autoAlpha: 1, yPercent: 0, duration: 0.8 },
        3.6,
      )
      .to(photo, { autoAlpha: 0, duration: ABSORB, ease: 'none' }, LAND - ABSORB)
      // 카드가 다 멈춘 뒤 03으로 넘어가며 사라짐
      .to(phone, { autoAlpha: 0, duration: 0.25 }, STRIP_STEP.end)
  );
}
