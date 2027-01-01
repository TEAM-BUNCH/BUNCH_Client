'use client';

import { AdPhotoCard, cn } from '@app/design-system';
import { type Ref, useEffect, useRef, useState } from 'react';
import { useReducedMotion } from '@/shared/hooks/useReducedMotion';
import { FEED_MESSAGES as text } from '../constants/messages';
import { useAfterEnterTransition } from '../hooks/useAfterEnterTransition';

// 숨김 안내를 보여 주는 시간(기능명세서 6.1.6 상세 4 「3초 뒤 자동으로 사라짐」)과, 그 뒤 카드가 접히며 사라지는 시간(요청 값, Figma에 없음)
const HIDDEN_NOTICE_MS = 3000;
const COLLAPSE_MS = 400;

// 화면 이동이 준 초점(RouteFocus의 제목·보이는 첫 요소)이거나 초점이 없음. 사용자가 옮긴 초점은 가져오지 않음
const isFocusUntouched = () => {
  const focused = document.activeElement;
  return (
    !focused ||
    focused === document.body ||
    focused.tagName === 'H1' ||
    focused.hasAttribute('data-quiet-focus')
  );
};

/**
 * 상세에서 숨기고 돌아온 피드의 그 카드 자리(기능명세서 6.1.6, Figma `5367:126625`): 숨김 안내 3초 → 접히며 사라짐
 * 3초와 초점 이동은 화면 전환이 끝난 뒤부터(전환 중에는 안내가 가려지고, 바로 준 초점은 RouteFocus가 제목으로 옮김)
 */
export function FeedHiddenAd({
  ref,
  title,
  onGone,
}: {
  ref?: Ref<HTMLLIElement> | undefined;
  title: string;
  /** 다 사라졌을 때. 초점이 카드에 있었는지를 함께 알림 */
  onGone: (_hadFocus: boolean) => void;
}) {
  const reducedMotion = useReducedMotion();
  const entered = useAfterEnterTransition(true);
  const [collapsing, setCollapsing] = useState(false);
  const cardRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!entered) return;
    if (isFocusUntouched()) cardRef.current?.focus({ preventScroll: true });
    const timer = setTimeout(() => setCollapsing(true), HIDDEN_NOTICE_MS);
    return () => clearTimeout(timer);
  }, [entered]);

  useEffect(() => {
    if (!collapsing) return;
    const timer = setTimeout(
      () => onGone(cardRef.current?.contains(document.activeElement) ?? false),
      reducedMotion ? 0 : COLLAPSE_MS,
    );
    return () => clearTimeout(timer);
  }, [collapsing, onGone, reducedMotion]);

  return (
    // 높이를 0으로 접고 목록 간격(32)만큼 위로 당겨, 항목이 빠질 때 아래 내용이 튀지 않게 함
    <li
      ref={ref}
      className={cn(
        'grid grid-rows-[1fr] transition-[grid-template-rows,opacity,margin-top] duration-400 ease-out motion-reduce:transition-none',
        collapsing && '-mt-s14 grid-rows-[0fr] opacity-0',
      )}
    >
      <div className="min-h-0 overflow-hidden">
        <AdPhotoCard
          ref={cardRef}
          state="hidden"
          title={title}
          // 처음부터 있던 알림 영역의 글자는 안 읽힐 수 있어, 초점 낭독으로 결과가 전달되게 이름에 안내를 포함
          aria-label={text.adHiddenCardLabel(title)}
        />
        {/* 있던 카드의 하트 줄(위 10 + 24)만큼 비워, 돌아왔을 때 아래 내용과 스크롤이 움직이지 않게 함 */}
        <div aria-hidden className="mt-s5 h-6" />
      </div>
    </li>
  );
}
