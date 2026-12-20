'use client';

import { useState, type ComponentProps, type ReactNode } from 'react';
import { cn } from '../../../utils';

export type PhotoSlideItem = {
  src: string;
  alt?: string | undefined;
  /** 사진을 받는 동안 칸 배경에 먼저 보일 이미지(이미 받은 같은 사진의 다른 주소, 받지 못하면 스켈레톤 색) */
  placeholderSrc?: string | undefined;
};

export type PhotoSlideProps = Omit<ComponentProps<'div'>, 'children' | 'style'> & {
  photo: PhotoSlideItem;
  /** 목록의 첫 사진(받는 순서·hero 처리 대상) */
  first: boolean;
  /** 화면 전환 공유 요소 키. 있으면 첫 사진을 `decoding` 없이 그리고 받은 뒤 lazy를 뗌 */
  heroKey?: string | undefined;
  /** 첫 사진을 받는 순서. true: 먼저(LCP), false: 화면에 다가올 때, 없으면 바로 */
  priority?: boolean | undefined;
  /** 사진 위에 얹을 내용 */
  children?: ReactNode;
};

/**
 * 사진 칸(사진 넘김의 한 장, `PhotoCarousel`·`BundlePhoto` thumbnail이 씀): 4:5 칸에 사진을 채우고 받기 전·실패 시 칸 바탕(회색)을 보임
 * 가로 스크롤 스냅 목록 안에 두는 것을 전제로 함. 칸 모양(모서리·태블릿 비율)과 위치 속성은 호출하는 쪽이 `className`·`data-*`로 정함
 */
export const PhotoSlide = ({
  photo,
  first,
  heroKey,
  priority,
  className,
  children,
  ...props
}: PhotoSlideProps) => {
  // 불러오지 못한 주소의 사진은 숨겨 iOS 깨진 이미지 표시(파란 물음표) 대신 칸 바탕을 보임. 새 주소를 받으면 다시 보임
  const [failedSrcs, setFailedSrcs] = useState<readonly string[]>([]);
  // hero 출발 사진을 받은 뒤에는 lazy 해제: lazy 원본의 복사본은 한두 프레임 빈 칸으로 그려져 흰 깜빡임(#763)
  const [heroLoaded, setHeroLoaded] = useState(false);

  return (
    <div
      {...props}
      // 화면 전환이 사진 대신 이 대체 이미지를 기다리게 알림(앱의 hero 가드)
      data-hero-placeholder={photo.placeholderSrc}
      // 사진을 받기 전·받지 못한 칸은 스켈레톤 색(hero가 사진을 기다리다 상한을 넘겨도 흰 칸으로 남지 않게), 대신 보일 이미지가 있으면 그 위에
      className={cn(
        'bg-surface-secondary relative aspect-4/5 w-full shrink-0 snap-center snap-always overflow-hidden bg-cover bg-center',
        className,
      )}
      style={
        photo.placeholderSrc
          ? { backgroundImage: `url(${JSON.stringify(photo.placeholderSrc)})` }
          : undefined
      }
    >
      <img
        src={photo.src}
        alt={photo.alt ?? ''}
        // hero로 이어지는 첫 사진은 decoding 없음(SSGOI 데모와 같게, async면 복사본·돌아온 카드가 decode 전까지 빔, #573)
        decoding={heroKey && first ? undefined : 'async'}
        loading={first && (priority !== false || heroLoaded) ? undefined : 'lazy'}
        fetchPriority={first && priority ? 'high' : undefined}
        onLoad={first && heroKey ? () => setHeroLoaded(true) : undefined}
        data-failed={failedSrcs.includes(photo.src) || undefined}
        onError={() =>
          setFailedSrcs((list) => (list.includes(photo.src) ? list : [...list, photo.src]))
        }
        className="absolute inset-0 size-full object-cover data-failed:opacity-0"
      />
      {children}
    </div>
  );
};
