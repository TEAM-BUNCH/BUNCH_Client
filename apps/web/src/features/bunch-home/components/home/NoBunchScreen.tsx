'use client';

import { Button } from '@app/design-system';
import Image, { type StaticImageData } from 'next/image';
import { useEffect, useRef } from 'react';
import blockedBunch from '@/shared/assets/images/empty/blocked-bunch.svg';
import bunchEmpty from '@/shared/assets/images/empty/bunch-empty.svg';
import { PageShell } from '@/shared/components/layout/PageShell';
import { BUNCH_HOME_MESSAGES } from '../../constants/messages';

/**
 * 참여 중인 번치가 없을 때의 번치 탭(기능명세 5.1.7, Figma 1892:36523): 헤더·「+」 없이 안내와 시작 버튼
 * `suspended`: 소속 번치가 모두 이용 제한됨(5.2.7, Figma 13139:51426)
 */
type NoBunchScreenProps = {
  reason?: 'none' | 'suspended' | undefined;
  /** 보던 화면이 이 화면으로 바뀌어 초점이 사라졌으면 제목으로 옮김. 안내 창·처리 중 덮개가 초점을 놓은 뒤 켬 */
  focusTitle?: boolean | undefined;
  onCreateBunch: () => void;
  onJoinBunch: () => void;
};

const CONTENT = {
  none: {
    image: bunchEmpty as StaticImageData,
    title: BUNCH_HOME_MESSAGES.noBunchTitle,
    description: BUNCH_HOME_MESSAGES.noBunchDescription,
  },
  suspended: {
    image: blockedBunch as StaticImageData,
    title: BUNCH_HOME_MESSAGES.noAvailableBunchTitle,
    description: BUNCH_HOME_MESSAGES.noAvailableBunchDescription,
  },
};

export function NoBunchScreen({
  reason = 'none',
  focusTitle = false,
  onCreateBunch,
  onJoinBunch,
}: NoBunchScreenProps) {
  const { image, title, description } = CONTENT[reason];
  const headingRef = useRef<HTMLHeadingElement>(null);
  // 화면 이동이 아니라 RouteFocus가 옮기지 않음
  useEffect(() => {
    if (!focusTitle) return;
    // 닫힌 안내가 DOM에서 빠지며 초점을 놓은 뒤 확인
    const frame = requestAnimationFrame(() => {
      if (document.activeElement === document.body)
        headingRef.current?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [focusTitle]);
  return (
    <PageShell>
      {/* 안내 이미지 72×72(Figma 5991:162053)와 문구 사이 16, 제목·설명 4, 문구와 버튼 사이 44, 버튼 사이 10 */}
      <div className="px-padding-p8 flex min-h-full items-center justify-center">
        <div className="gap-s17 flex w-full flex-col">
          <div className="gap-s8 flex flex-col items-center text-center">
            {/* SVG import 타입이 any라 정적 이미지로 명시, 테스트(vitest)에선 문자열이라 크기는 직접 넘김 */}
            <Image src={image} alt="" width={72} height={72} />
            <div className="gap-s2 flex flex-col items-center">
              {/* 헤더가 없어 보이는 안내가 화면 제목 */}
              <h1
                ref={headingRef}
                tabIndex={-1}
                className="typography-body-1-medium text-text-tertiary break-keep outline-none"
              >
                {title}
              </h1>
              <p className="typography-body-4-regular text-text-quaternary break-keep whitespace-pre-line">
                {description}
              </p>
            </div>
          </div>
          <div className="gap-s5 flex flex-col">
            <Button className="w-full" onClick={onCreateBunch}>
              새 번치 만들기
            </Button>
            <Button variant="tertiary" className="w-full" onClick={onJoinBunch}>
              초대 링크로 참여하기
            </Button>
          </div>
        </div>
      </div>
    </PageShell>
  );
}
