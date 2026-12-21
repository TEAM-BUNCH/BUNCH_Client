import type { CSSProperties } from 'react';
import Image from 'next/image';
import iconPink from '../assets/bunchIconPink.webp';
import iconPurple from '../assets/bunchIconPurple.webp';
import iconYellow from '../assets/bunchIconYellow.webp';

const BUNCHES = [
  { name: '낭마니들', icon: iconPink, hasNews: true },
  { name: '퇴근런클럽', icon: iconPurple, hasNews: false },
  { name: '뭉버니', icon: iconYellow, hasNews: false },
];

/** 번치 목록이 한 줄씩 올라오며 나타나는 그림 */
export function BunchList() {
  return (
    <div className="desktop:top-168 desktop:left-365 desktop:w-268 desktop:gap-2 absolute top-166 left-115 flex w-200 flex-col gap-4">
      {BUNCHES.map(({ name, icon, hasNews }, index) => (
        <div
          key={name}
          className="bg-surface-primary text-primitive-gray-800 typography-caption-3-regular play:animate-show desktop:typography-label-2-medium desktop:h-52 desktop:gap-12 desktop:rounded-r8 desktop:p-10 desktop:[--show-y:--spacing(18)] rounded-r4 flex h-40 items-center gap-8 p-8 [--show-duration:1s] [--show-y:--spacing(13.5)]"
          style={{ '--show-delay': `${index * 0.2}s` } as CSSProperties}
        >
          <Image
            src={icon}
            width={32}
            height={32}
            alt=""
            unoptimized
            className="desktop:size-32 desktop:rounded-r5 rounded-r3 size-24"
          />
          {name}
          {hasNews && (
            <span className="bg-primitive-pink-300 desktop:mr-10 desktop:ml-auto desktop:size-10 -ml-2 size-6 rounded-full" />
          )}
        </div>
      ))}
    </div>
  );
}
