import type { ComponentProps } from 'react';
import Image from 'next/image';
import { APP_STORE_URL } from '@/constants/headerLinks';

type AppStoreButtonProps = Omit<ComponentProps<'a'>, 'href' | 'children'> & {
  /** 모바일에서도 「에서 받기」까지 보임. 헤더는 좁아서 모바일에 「App Store」만 */
  isLabelFull?: boolean;
};

/** 헤더와 10 CTA가 같이 쓰는 App Store 버튼. 마우스로 올리면 PC에서만 바탕이 옅은 회색으로 바뀜(시안 Button / App Store) */
export function AppStoreButton({
  isLabelFull = false,
  className = '',
  ...props
}: AppStoreButtonProps) {
  return (
    <a
      href={APP_STORE_URL}
      aria-label="App Store에서 받기"
      className={`bg-surface-primary text-primitive-gray-800 typography-label-3-medium desktop:typography-label-2-medium desktop:h-38 desktop:gap-6 desktop:pr-16 desktop:pl-12 desktop:hover:bg-primitive-gray-100 flex h-34 items-center gap-4 rounded-full px-12 whitespace-nowrap outline-white transition-colors duration-200 ease-out focus-visible:outline-2 focus-visible:outline-offset-2 ${className}`}
      {...props}
    >
      <Image
        src="/icons/apple.svg"
        alt=""
        width={18}
        height={18}
        className="desktop:size-18 size-16"
      />
      <span>
        App Store<span className={isLabelFull ? '' : 'desktop:inline hidden'}>에서 받기</span>
      </span>
    </a>
  );
}
