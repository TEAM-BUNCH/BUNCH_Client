import type { CSSProperties } from 'react';
import Image from 'next/image';
import photo01 from '../assets/photo01.webp';
import photo03 from '../assets/photo03.webp';
import photo14 from '../assets/photo14.webp';

// 시안에서 사진을 자른 위치(사진 칸 크기의 %)
const BUNDLES = [
  { photo: photo14, crop: { width: '100%', left: 0, top: '-14.14%' } },
  { photo: photo01, crop: { width: '124.39%', left: '-7.66%', top: 0 } },
  { photo: photo03, crop: { width: '100%', left: 0, top: '-7.29%' } },
];

/** 번들 카드가 한 장씩 올라오며 나타나는 그림 */
export function BundleCards() {
  return (
    <div className="desktop:top-194 desktop:left-354 desktop:gap-8 absolute top-148 left-167.25 flex gap-4">
      {BUNDLES.map(({ photo, crop }, index) => (
        <div
          key={photo.src}
          className="bg-surface-primary play:animate-show desktop:h-137 desktop:w-98.75 desktop:rounded-r7 desktop:p-8 desktop:[--show-y:--spacing(36)] rounded-r3 h-64.75 w-46.5 p-4 [--show-duration:1.05s] [--show-y:--spacing(17)]"
          style={{ '--show-delay': `${index * 0.22}s` } as CSSProperties}
        >
          <div className="desktop:h-95 desktop:rounded-r5 rounded-r2 relative h-44.75 overflow-hidden">
            <Image
              src={photo}
              width={928}
              height={1232}
              alt=""
              unoptimized
              className="absolute h-auto max-w-none"
              style={crop}
            />
          </div>
        </div>
      ))}
    </div>
  );
}
