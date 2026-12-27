import type { RefObject } from 'react';
import { useGSAP } from '@gsap/react';
import gsap from 'gsap';
import { MEDIA_QUERY } from '@/constants/mediaQuery';
import { BLOCK_SIZE, BLOCKS } from './ctaLayout';

// 기능 카드 4색(화면설계서)과 빛 덩어리마다 커서 주변을 도는 속도·위상(프로토타입 값)
const COLORS = ['254,136,214', '106,114,250', '38,226,106', '255,161,0'];
const ORBITS = [
  [0.9, 0],
  [0.7, 1.6],
  [1.1, 3.1],
  [0.8, 4.7],
] as const;
// 빛이 블록보다 30px 넓게 깔림(`-inset-30`). 커서에서 이 거리 밖의 블록은 그리지 않음
const BLEED = 30;
const REACH = 380;
const STAGE_WIDTH = 1440;
const STOPS = [0.85, 0.62, 0.36, 0.16, 0.05, 0];
const STOP_AT = [0, 18, 38, 58, 78, 100];
const MASK =
  '#000 0%,rgba(0,0,0,.8) 20%,rgba(0,0,0,.5) 42%,rgba(0,0,0,.22) 64%,rgba(0,0,0,.06) 84%,transparent 100%';
// 블록 바탕색(bg-primitive-gray-700)
const BASE = 'var(--color-primitive-gray-700)';

const GLOW_QUERY = `(hover: hover) and (pointer: fine) and ${MEDIA_QUERY.desktop}`;

const gradient = (color: string, radius: number, x: number, y: number, unit: number) =>
  `radial-gradient(circle ${radius * unit}px at ${x * unit}px ${y * unit}px,${STOPS.map(
    (alpha, index) => `rgba(${color},${alpha}) ${STOP_AT[index]}%`,
  ).join(',')})`;

/**
 * 10 블록 안에서만 보이는 커서 빛(웹 전용). 빛 덩어리 4개가 커서를 조금 늦게 따라가며 맴돌고,
 * 커서에서 멀수록 블록 원래 색으로 돌아감. 좌표는 시안 px로 계산해 지금 무대 배율(`unit`)을 곱함
 */
export function useBlockGlow(
  rootRef: RefObject<HTMLElement | null>,
  isDesktop: boolean,
  isOnRef: RefObject<boolean>,
) {
  useGSAP(
    () => {
      const root = rootRef.current;
      if (!root || !isDesktop) return;
      // 개발자 도구 기기 모드를 끄면 화면이 넓어진 뒤에 마우스로 돌아오므로, 처음 한 번이 아니라 그릴 때마다 확인
      const glowQuery = window.matchMedia(GLOW_QUERY);
      const reducedQuery = window.matchMedia(MEDIA_QUERY.reducedMotion);

      const glows = [...root.querySelectorAll<HTMLElement>('[data-cta="glow"]')];
      const blocks = BLOCKS.desktop;
      const size = BLOCK_SIZE.desktop;
      const pointer = { x: 0, y: 0, isInside: false, isSeen: false };
      const follow = { x: 0, y: 0, strength: 0 };
      let unit = 1;

      const onMove = (event: PointerEvent) => {
        const rect = root.getBoundingClientRect();
        unit = rect.width / STAGE_WIDTH;
        if (!unit) return;
        pointer.x = (event.clientX - rect.left) / unit;
        pointer.y = (event.clientY - rect.top) / unit;
        pointer.isInside = true;
        if (!pointer.isSeen) Object.assign(follow, { x: pointer.x, y: pointer.y });
        pointer.isSeen = true;
      };
      const onLeave = () => {
        pointer.isInside = false;
      };

      const tick = (seconds: number, deltaMs: number) => {
        const delta = Math.min(64, deltaMs) / 1000;
        const canGlow = glowQuery.matches && !reducedQuery.matches;
        const isActive = canGlow && pointer.isInside && Boolean(isOnRef.current);
        // 창 크기가 바뀌어도 포인터를 움직이기 전에 배율이 맞도록 빛을 그리는 동안 다시 잼
        if (isActive) unit = root.getBoundingClientRect().width / STAGE_WIDTH || unit;
        follow.strength += ((isActive ? 1 : 0) - follow.strength) * Math.min(1, delta * 3);
        // 동작 줄이기를 켜면 서서히 흐려지지 않고 바로 끔
        if ((follow.strength < 0.004 || reducedQuery.matches) && !isActive) {
          if (follow.strength > 0) glows.forEach((glow) => (glow.style.opacity = '0'));
          follow.strength = 0;
          return;
        }
        follow.x += (pointer.x - follow.x) * Math.min(1, delta * 5);
        follow.y += (pointer.y - follow.y) * Math.min(1, delta * 5);
        const lights = ORBITS.map(([speed, phase], index) => [
          follow.x +
            Math.cos(seconds * speed + phase) * 110 +
            Math.sin(seconds * 0.53 * (index + 1)) * 40,
          follow.y +
            Math.sin(seconds * speed * 1.2 + phase) * 90 +
            Math.cos(seconds * 0.41 * (index + 2)) * 35,
        ]);

        glows.forEach((glow, index) => {
          const block = blocks[index];
          if (!block) return;
          const dx = Math.max(block.x - follow.x, 0, follow.x - block.x - size);
          const dy = Math.max(block.y - follow.y, 0, follow.y - block.y - size);
          if (Math.hypot(dx, dy) > REACH) {
            glow.style.opacity = '0';
            return;
          }
          const toLocal = (x: number, y: number) =>
            [x - block.x + BLEED, y - block.y + BLEED] as const;
          const background = lights
            .map(([x = 0, y = 0], light) =>
              gradient(
                COLORS[light] ?? '',
                300 + 40 * Math.sin(seconds * 1.3 + light * 1.7),
                ...toLocal(x, y),
                unit,
              ),
            )
            .join(',');
          const [maskX, maskY] = toLocal(follow.x, follow.y);
          const mask = `radial-gradient(circle ${360 * unit}px at ${maskX * unit}px ${maskY * unit}px,${MASK})`;
          glow.style.background = `${background},${BASE}`;
          glow.style.maskImage = mask;
          glow.style.opacity = follow.strength.toFixed(3);
        });
      };

      window.addEventListener('pointermove', onMove, { passive: true });
      document.documentElement.addEventListener('pointerleave', onLeave);
      gsap.ticker.add(tick);
      return () => {
        window.removeEventListener('pointermove', onMove);
        document.documentElement.removeEventListener('pointerleave', onLeave);
        gsap.ticker.remove(tick);
      };
    },
    { dependencies: [isDesktop] },
  );
}
