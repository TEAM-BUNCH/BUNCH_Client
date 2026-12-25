import type { StageLayout } from '@/lib/stageLayout';
import { CARD } from '../02-carousel/cardStrip';
import { BOX, CARD_SHADOW, PHONE_OUTLINE, PHONE_SHADOW, POP_AREA } from './popLayout';
import { getCardOutline, getPopFrame, PERSPECTIVE, type PopCard, type PopFrame } from './popMotion';

type Point = readonly [number, number];

const toPolygon = (points: readonly Point[]) =>
  `polygon(${points
    .map(([x, y]) => `${(x / POP_AREA.width) * 100}% ${(y / POP_AREA.height) * 100}%`)
    .join(', ')})`;

/** 카드 요소는 캐러셀 카드 크기로 두고 transform으로만 옮김 */
const getCardTransform = (card: PopCard, [shadowX, shadowY]: Point = [0, 0]) => {
  const { x, y, width, height, scale, rotate } = card;
  const toLength = (value: number) => `calc(${value} * var(--stage-px))`;
  const moveX = toLength(x + shadowX * card.lift - CARD.width / 2);
  const moveY = toLength(y + shadowY * card.lift - CARD.height / 2);

  return `translate(${moveX}, ${moveY}) perspective(${toLength(PERSPECTIVE)}) rotateX(${rotate[0]}deg) rotateY(${rotate[1]}deg) rotateZ(${rotate[2]}deg) scale(${(width * scale) / CARD.width}, ${(height * scale) / CARD.height})`;
};

// 가로세로 배율이 달라도 모서리가 둥글게 보이도록 비율로 지정
const getCardRadius = ({ radius, width, height }: PopCard) =>
  `${(radius / width) * 100}% / ${(radius / height) * 100}%`;

/** 흰 박스와 함께 커지고 폰과 함께 움직이는 폰의 윤곽 */
const getPhonePoints = ({ box, phone, exit }: PopFrame) => {
  const centerX = BOX.left + BOX.width / 2;
  const centerY = BOX.top + BOX.height / 2;
  return PHONE_OUTLINE.map(([x, y]): Point => [
    centerX + (x + phone.x - centerX) * box.scale,
    // 그림자는 카드와 함께 올라가므로 그만큼 되돌림
    centerY + (y + phone.y - centerY) * box.scale + box.y - exit.y,
  ]);
};

/** 03 장면의 요소를 찾아, 시각을 넘기면 그때의 모습으로 배치하는 함수를 반환 */
export function createPopPlacer(root: HTMLElement, layout: StageLayout) {
  const find = (name: string) => [...root.querySelectorAll<HTMLElement>(`[data-pop="${name}"]`)];
  const [box] = find('box');
  const [phone] = find('phone');
  const [cardLayer] = find('cards');
  const [phoneShadowLayer] = find('phone-shadows');
  const cards = find('card');
  const phoneShadows = find('phone-shadow');
  const [cardShadowLayer] = find('card-shadows');
  const [cardShadow] = find('card-shadow');
  const photos = find('photo');

  const placeShadow = (element: HTMLElement | undefined, card: PopCard, distance: Point) => {
    if (!element) return;
    element.style.transform = getCardTransform(card, distance);
    element.style.borderRadius = getCardRadius(card);
    element.style.opacity = String(card.opacity * card.lift);
  };

  return (step: number) => {
    const frame = getPopFrame(step, layout);

    if (box) {
      box.style.opacity = String(frame.box.opacity);
      box.style.transform = `translateY(calc(${frame.box.y} * var(--stage-px))) scale(${frame.box.scale})`;
    }
    if (phone) {
      phone.style.opacity = String(frame.phone.opacity);
      phone.style.transform = `translate(calc(${frame.phone.x} * var(--stage-px)), calc(${frame.phone.y} * var(--stage-px)))`;
    }
    if (cardLayer) {
      cardLayer.style.opacity = String(frame.exit.opacity);
      cardLayer.style.transform = `translateY(calc(${frame.exit.y} * var(--stage-px)))`;
    }
    if (phoneShadowLayer) {
      phoneShadowLayer.style.clipPath = toPolygon(getPhonePoints(frame));
      // 그림자끼리 겹친 곳이 더 진해지지 않게 투명도를 층 전체에 적용
      phoneShadowLayer.style.opacity = String(
        frame.box.opacity * frame.phone.opacity * PHONE_SHADOW.opacity,
      );
    }

    frame.cards.forEach((card, index) => {
      const photo = photos[index];
      if (photo) photo.style.opacity = String(card.absorbed);
      const element = cards[index];
      if (element) {
        element.style.transform = getCardTransform(card);
        element.style.borderRadius = getCardRadius(card);
        element.style.opacity = String(card.opacity);
      }
      placeShadow(phoneShadows[index], card, PHONE_SHADOW.distance);
    });

    const [behind, second] = frame.cards;
    if (cardShadowLayer && behind && second) {
      cardShadowLayer.style.clipPath = toPolygon(getCardOutline(behind));
      cardShadowLayer.style.opacity = String(behind.opacity * CARD_SHADOW.opacity);
      placeShadow(cardShadow, second, CARD_SHADOW.distance);
    }
  };
}
