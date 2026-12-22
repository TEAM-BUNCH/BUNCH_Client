import { describe, expect, it } from 'vitest';
import { CARD, getSlotX, getStripFrame, STRIP_STEP } from '../02-carousel/cardStrip';
import { CAROUSEL_FRAME } from '../02-carousel/carouselLayout';
import { PHONE_PHOTO_CENTER, POP_CARDS, POP_FRAME } from './popLayout';
import { getCardOutline, getPopFrame, POP_STEP, type PopCard } from './popMotion';

const LAYOUTS = ['desktop', 'mobile'] as const;

describe.each(LAYOUTS)('03 팝 카드의 움직임(%s)', (layout) => {
  it('캐러셀에서 멈춰 있던 카드와 같은 자리와 크기에서 시작한다', () => {
    const strip = CAROUSEL_FRAME[layout];
    const pop = POP_FRAME[layout];

    getPopFrame(POP_STEP.start, layout).cards.forEach((card, index) => {
      const slotX = getSlotX(POP_CARDS[index]?.slot ?? 0);
      expect(pop.left + card.x * pop.scale).toBeCloseTo(strip.left + slotX * strip.scale);
      expect(pop.top + card.y * pop.scale).toBeCloseTo(
        strip.top + (CARD.top + CARD.height / 2) * strip.scale,
      );
      expect(card.width * pop.scale).toBeCloseTo(CARD.width * strip.scale);
    });
  });

  it('쉬는 시각에는 박스·폰과 카드 4장이 시안의 자리에 또렷하게 놓인다', () => {
    const { box, phone, cards, exit } = getPopFrame(POP_STEP.rest, layout);

    expect(box).toMatchObject({ opacity: 1, scale: 1 });
    expect(phone.opacity).toBe(1);
    expect(exit.opacity).toBe(1);
    cards.forEach((card, index) => {
      const target = POP_CARDS[index];
      expect(card.opacity).toBe(1);
      expect(card.absorbed).toBe(0);
      expect(card.scale).toBe(1);
      expect(card.x - card.width / 2).toBeCloseTo(target?.left ?? 0);
      expect(card.y - card.height / 2).toBeCloseTo(target?.top ?? 0);
    });
  });

  it('카드가 차례로 폰 속으로 들어가고, 들어간 순서대로 폰 화면의 사진이 바뀐다', () => {
    const absorbed = [7.6, 8.02, 8.24, 8.46, 8.68].map(
      (step) => getPopFrame(step, layout).cards.filter((card) => card.absorbed > 0.99).length,
    );
    expect(absorbed).toEqual([0, 1, 2, 3, 4]);

    getPopFrame(8.69, layout).cards.forEach(({ x, y, opacity }) => {
      expect(x).toBeCloseTo(PHONE_PHOTO_CENTER.x);
      expect(y).toBeCloseTo(PHONE_PHOTO_CENTER.y);
      expect(opacity).toBe(0);
    });
  });

  it('끝나면 모두 사라진다', () => {
    const { box, phone, exit } = getPopFrame(POP_STEP.end, layout);
    expect([box.opacity, phone.opacity, exit.opacity]).toEqual([0, 0, 0]);
  });
});

it('모바일 카드는 앞뒤로 기울지 않고 평면에서만 회전한다', () => {
  [POP_STEP.rest, 8].forEach((step) => {
    getPopFrame(step, 'mobile').cards.forEach(({ rotate }, index) => {
      const desktop = getPopFrame(step, 'desktop').cards[index];
      expect(rotate).toEqual([0, 0, desktop?.rotate[2]]);
    });
  });
});

it('카드 윤곽은 카드보다 1px 넓고, 기울이면 가까워진 쪽이 커진다', () => {
  const [card] = getPopFrame(POP_STEP.rest, 'desktop').cards;
  const getSize = (rotate: PopCard['rotate']) => {
    const outline = getCardOutline({
      ...(card as PopCard),
      x: 0,
      y: 0,
      width: 100,
      height: 200,
      rotate,
    });
    const xs = outline.map(([x]) => x);
    const ys = outline.map(([, y]) => y);
    return [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)] as const;
  };

  [-51, 51, -101, 101].forEach((edge, index) => {
    expect(getSize([0, 0, 0])[index]).toBeCloseTo(edge);
  });
  // 양수로 rotateY하면 왼쪽이 화면 앞으로 나옴
  const [left, right] = getSize([0, 60, 0]);
  expect(-left).toBeGreaterThan(right);
  expect(right).toBeLessThan(51);
});

it('팝 카드로 바뀐 카드는 캐러셀에서 먼저 사라지고, 나머지는 천천히 사라진다', () => {
  const getShown = (step: number) =>
    getStripFrame(step, 0).cards.filter(({ opacity }) => opacity > 0.5).length;

  const before = getShown(STRIP_STEP.end);
  expect(getShown(STRIP_STEP.swapped)).toBe(before - POP_CARDS.length);
  expect(getShown(STRIP_STEP.left)).toBe(0);
});
