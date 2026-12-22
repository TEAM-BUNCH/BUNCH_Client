import { useGSAP } from '@gsap/react';
import gsap from 'gsap';
import Image from 'next/image';
import { useRef } from 'react';
import { APP_STORE_URL } from '@/constants/headerLinks';
import { stagePx, type StageLayout } from '@/lib/stageLayout';
import { TypedTitle } from '../09-people/TypedTitle';
import {
  BLOCK_SIZE,
  BLOCKS,
  CONTACTS,
  CTA_STEP,
  CTA_SUB,
  CTA_TITLE,
  REWIND_FROM,
  REWIND_SPEED,
} from './ctaLayout';
import { createCtaTimeline } from './ctaTimeline';
import { useBlockGlow } from './useBlockGlow';

type CtaSceneProps = { layout: StageLayout; getStep: () => number };

/** 10 CTA. 09의 타일이 화면을 다 덮으면 시간으로 재생되고, 스크롤을 올리면 3배 빠르게 되감음 */
export function CtaScene({ layout, getStep }: CtaSceneProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const isOnRef = useRef(false);
  const timelineRef = useRef<gsap.core.Timeline>(null);
  // 키보드 포커스로 연 동안은 스크롤이 따라오기 전이라도 숨기지 않음
  const isFocusedRef = useRef(false);

  useGSAP(
    () => {
      const root = rootRef.current;
      if (!root) return;
      const timeline = createCtaTimeline(root, layout);
      timelineRef.current = timeline;
      let isShown = false;
      gsap.set(root, { opacity: 0, pointerEvents: 'none' });
      const check = () => {
        const step = getStep();
        const isOn = step >= CTA_STEP;
        if (isOn) isFocusedRef.current = false;
        if (isOn !== isOnRef.current) {
          isOnRef.current = isOn;
          if (isOn) timeline.timeScale(1).play();
          else timeline.timeScale(REWIND_SPEED).reverse();
        }
        const isFar = !isOn && step < REWIND_FROM && !isFocusedRef.current;
        if (isFar && timeline.progress() > 0) timeline.progress(0).pause();
        // 되감기가 처음까지 끝날 때까지 10을 남겨 둠
        const shouldShow = isOn || timeline.progress() > 0;
        if (shouldShow === isShown) return;
        isShown = shouldShow;
        // 숨긴 장면의 링크에 포커스가 남아 보이지 않는 링크가 눌리지 않게 함
        const focused = document.activeElement;
        if (!shouldShow && focused instanceof HTMLElement && root.contains(focused)) focused.blur();
        gsap.set(root, {
          opacity: shouldShow ? 1 : 0,
          pointerEvents: shouldShow ? 'auto' : 'none',
        });
      };
      gsap.ticker.add(check);
      return () => gsap.ticker.remove(check);
    },
    { scope: rootRef, dependencies: [layout] },
  );
  useBlockGlow(rootRef, layout === 'desktop', isOnRef);

  // 키보드로 버튼·링크에 닿으면 재생을 건너뛰어 포커스 표시가 바로 보이게 하고, 장면 전이면 여기까지 스크롤
  const showOnFocus = () => {
    // 되감는 중이면 멈춰서 끝 상태를 유지
    timelineRef.current?.pause().progress(1);
    if (getStep() >= CTA_STEP) return;
    isFocusedRef.current = true;
    window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' });
  };

  return (
    <div
      ref={rootRef}
      data-cta="scene"
      onFocus={showOnFocus}
      onBlur={(event) => {
        if (event.currentTarget.contains(event.relatedTarget)) return;
        isFocusedRef.current = false;
        // 포커스로 멈춘 끝 상태를, 아직 장면 앞이면 다시 되감음
        if (!isOnRef.current) timelineRef.current?.timeScale(REWIND_SPEED).reverse();
      }}
      className="pointer-events-none absolute inset-0 opacity-0"
    >
      {/* 되감는 동안 뒤의 09(타일과 제목)를 가리는 바탕 */}
      <div
        aria-hidden="true"
        className="bg-primitive-gray-900 absolute top-[calc(50%-50svh)] left-[calc(50%-50vw)] h-lvh w-screen"
      />
      <CtaContent layout={layout} isMoving />
    </div>
  );
}

/** 동작 줄이기에서 보이는 정지 화면. 블록이 다 쌓이고 모든 문구가 나온 상태(시안 10) */
export function StillCtaScene({ layout }: { layout: StageLayout }) {
  return <CtaContent layout={layout} isMoving={false} />;
}

const HIDDEN = 'opacity-0';

function CtaContent({ layout, isMoving }: { layout: StageLayout; isMoving: boolean }) {
  const hidden = isMoving ? HIDDEN : '';

  return (
    <>
      {BLOCKS[layout].map(({ x, y, width, corner }) => (
        <div
          key={`${x}-${y}`}
          aria-hidden="true"
          data-cta="block"
          className={`bg-primitive-gray-700 absolute overflow-hidden ${corner} ${isMoving ? 'opacity-0 will-change-transform' : ''}`}
          style={{
            left: stagePx(x),
            top: stagePx(y),
            width: stagePx(width),
            height: stagePx(BLOCK_SIZE[layout]),
          }}
        >
          {isMoving && layout === 'desktop' && (
            <span
              data-cta="glow"
              className="absolute -inset-30 rounded-[inherit] opacity-0"
              style={{ filter: `blur(${stagePx(22)})` }}
            />
          )}
        </div>
      ))}
      <p
        data-cta="sub"
        className={`typography-body-3-regular desktop:typography-body-1-regular text-primitive-gray-400 desktop:top-280.5 absolute inset-x-0 top-320 text-center ${hidden}`}
      >
        {CTA_SUB}
      </p>
      <TypedTitle
        data-cta="title"
        lines={CTA_TITLE}
        isTyped={isMoving && layout === 'desktop'}
        className={`typography-title-2-medium desktop:typography-display-1-medium desktop:top-332.5 absolute inset-x-0 top-349 text-center ${isMoving && layout === 'mobile' ? HIDDEN : ''}`}
      />
      <a
        data-cta="button"
        href={APP_STORE_URL}
        className={`bg-surface-primary text-primitive-gray-800 typography-label-2-medium desktop:top-494.5 desktop:left-613.5 absolute top-453 left-81 flex h-38 w-213 items-center gap-8 rounded-full pl-24 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${hidden}`}
      >
        <Image src="/icons/apple.svg" alt="" width={18} height={18} className="size-18" />
        App Store에서 받기
      </a>
      <Contact className={hidden} />
    </>
  );
}

function Contact({ className }: { className: string }) {
  return (
    <div
      data-cta="contact"
      className={`desktop:top-767.5 desktop:left-58 desktop:items-start desktop:gap-6 desktop:right-auto absolute inset-x-0 top-662 flex flex-col items-center gap-6 ${className}`}
    >
      <h3 className="typography-caption-2-regular text-primitive-gray-400">Contact us</h3>
      <ul className="desktop:items-start desktop:gap-2 flex flex-col items-center">
        {CONTACTS.map(({ label, href, icon, kind }) => (
          <li key={href}>
            <a
              href={href}
              {...(href.startsWith('http') ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
              className="typography-body-3-regular desktop:typography-body-2-regular desktop:gap-8 text-primitive-gray-400 flex items-center gap-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              <Image src={icon} alt="" width={20} height={20} className="desktop:size-20 size-16" />
              <span className="sr-only">{kind} </span>
              {label}
              {href.startsWith('http') && <span className="sr-only">(새 창)</span>}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
