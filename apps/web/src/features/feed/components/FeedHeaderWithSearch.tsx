import type { MouseEvent } from 'react';
import {
  Header,
  LineBellDotLargeIcon,
  LineBellLargeIcon,
  LineMemberPlusLargeIcon,
  ProfileImage,
  Skeleton,
} from '@app/design-system';
import Image, { type StaticImageData } from 'next/image';
import Link from 'next/link';
import wordmarkSvg from '@/shared/assets/images/logo/wordmark-dark.svg';
import type { FeedViewer } from '../lib/types';
import { FEED_MESSAGES as text } from '../constants/messages';

const WORDMARK = wordmarkSvg as StaticImageData;

// 24px 아이콘, 터치 영역은 before로 40px까지 넓힘(번치 홈 헤더와 같은 방식)
const iconLinkClass =
  'text-icon-primary focus-visible:outline-border-brand relative flex cursor-pointer touch-manipulation items-center justify-center rounded-full before:absolute before:-inset-2 focus-visible:outline-2 focus-visible:outline-offset-2';

type FeedHeaderWithSearchProps = {
  /** 내 정보. `null`이면 소속 번치 없음, `undefined`면 아직 모르거나 받지 못함 */
  viewer: FeedViewer | null | undefined;
  /** 내 정보를 받는 중(번치 이미지 자리에 회색 원을 둬 응답 뒤 알림이 밀리지 않게 함) */
  viewerPending: boolean;
  /** 로고를 눌렀을 때(맨 위로) */
  onLogoClick: () => void;
  /** 번치 검색 화면(6.4.1) 주소. 화면이 생기기 전이라 호출하는 쪽이 정함 */
  searchHref: string;
  notificationsHref: string;
  /** 지금 번치에 읽지 않은 알림이 있는지(알림 아이콘에 점) */
  hasUnreadNotifications?: boolean | undefined;
  bunchHomeHref: string;
  /** 번치 이미지를 눌렀을 때(iOS 쉘의 탭 전환). 막으면(`preventDefault`) 링크 이동 안 함 */
  onBunchHomeClick?: ((_event: MouseEvent<HTMLAnchorElement>) => void) | undefined;
};

/**
 * 새 피드 헤더(Figma `13282:57533`, 기능명세서 6.1.2·IMP-006): 번치 검색 · 로고(맨 위로) · 알림 · 현재 번치 이미지
 * 소속 번치가 없어도 검색과 로고는 보이고 알림·번치 이미지만 숨김(6.1.7)
 * 번치 검색 화면이 생기면 피드 화면의 `FeedHeader`를 이 헤더로 교체
 */
export function FeedHeaderWithSearch({
  viewer,
  viewerPending,
  onLogoClick,
  searchHref,
  notificationsHref,
  hasUnreadNotifications = false,
  bunchHomeHref,
  onBunchHomeClick,
}: FeedHeaderWithSearchProps) {
  return (
    <Header
      leading={
        <>
          {/* 양쪽 칸을 64px(Figma 왼쪽 칸 폭, 오른쪽 아이콘 24 + 12 + 28)로 맞춰 오른쪽이 비어도 로고가 가운데 */}
          <span className="flex w-16 shrink-0 items-center">
            <Link
              href={searchHref}
              aria-label={text.bunchSearch}
              className={`press-icon-overlay ${iconLinkClass}`}
            >
              <LineMemberPlusLargeIcon />
            </Link>
          </span>
          <span className="flex min-w-0 flex-1 justify-center">
            <button
              type="button"
              aria-label={text.scrollTop}
              onClick={onLogoClick}
              // 로고 높이 19px, 누르는 영역은 before로 위아래 12px씩 넓혀 43px
              className="focus-visible:outline-border-brand rounded-r2 relative flex cursor-pointer touch-manipulation before:absolute before:inset-x-0 before:-inset-y-3 focus-visible:outline-2 focus-visible:outline-offset-2"
            >
              <Image src={WORDMARK} alt="" width={76} height={19} preload />
            </button>
          </span>
        </>
      }
      trailing={
        <span className="flex w-16 justify-end">
          {viewer === null ? null : (
            // 알림과 번치 이미지 사이 12px(Figma 13282:57533). 누르는 영역은 마주 보는 쪽만 6px씩 넓혀 겹치지 않음
            <span className="gap-s6 flex items-center">
              <Link
                href={notificationsHref}
                aria-label={hasUnreadNotifications ? text.notificationsUnread : text.notifications}
                // 누르는 동안 아이콘 0.917과 뒤 배경(Figma 8332:57930 B). 옆 번치 이미지 링크는 아이콘이 아니라 뺌
                className={`press-icon-overlay ${iconLinkClass} before:-right-1.5`}
              >
                {hasUnreadNotifications ? <LineBellDotLargeIcon /> : <LineBellLargeIcon />}
              </Link>
              {/* 받는 중에는 같은 크기의 회색 원, 요청이 실패하면 그리지 않음 */}
              {viewer ? (
                <Link
                  href={bunchHomeHref}
                  aria-label={text.currentBunch(viewer.name)}
                  className={`${iconLinkClass} before:-left-1.5`}
                  {...(onBunchHomeClick && { onClick: onBunchHomeClick })}
                >
                  <ProfileImage
                    size="XXS"
                    src={viewer.imageSrc}
                    alt=""
                    className="outline-border-tertiary size-7 outline -outline-offset-1"
                  />
                </Link>
              ) : viewerPending ? (
                <Skeleton shape="round" data-testid="feed-bunch-placeholder" className="size-7" />
              ) : null}
            </span>
          )}
        </span>
      }
    />
  );
}
