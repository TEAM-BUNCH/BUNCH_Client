import type { ComponentType, CSSProperties } from 'react';
import type { StageLayout } from '@/lib/stageLayout';
import { BunchList } from './BunchList';
import { BundleCards } from './BundleCards';
import { Envelope } from './Envelope';
import { FEATURE_CARDS, getCardStyle, getStackMove, type FeatureName } from './featureLayout';
import { VisibilityToggle } from './VisibilityToggle';

const DEMO: Record<FeatureName, ComponentType> = {
  bunches: BunchList,
  invite: Envelope,
  visibility: VisibilityToggle,
  profile: BundleCards,
};

/** 06 기능 카드. 카드 안의 움직임은 마우스를 올리거나(데스크톱) 화면에 들어오면 한 번 재생 */
export function FeatureScene({ layout }: { layout: StageLayout }) {
  return <FeatureCards layout={layout} rise={0} />;
}

/** 동작 줄이기에서 보이는 정지 화면 */
export function StillFeatureScene({ layout }: { layout: StageLayout }) {
  return <FeatureCards layout={layout} rise={1} />;
}

function FeatureCards({ layout, rise }: { layout: StageLayout; rise: number }) {
  return (
    <div data-feature="scene" className="pointer-events-none absolute inset-0">
      <div
        data-feature="stack"
        className="absolute inset-0"
        style={{ '--stack': 0, transform: getStackMove(layout) } as CSSProperties}
      >
        {FEATURE_CARDS.map(({ name, color, title, text, place }) => {
          const Demo = DEMO[name];
          return (
            <section
              key={name}
              data-feature="card"
              data-play="off"
              className={`text-text-primary rounded-r11 desktop:rounded-r13 absolute will-change-transform ${color}`}
              style={
                {
                  '--rise': rise,
                  '--exit': 0,
                  '--fade': 0,
                  ...getCardStyle(layout, place[layout]),
                } as CSSProperties
              }
            >
              <div className="desktop:top-40 desktop:left-44 absolute top-28 left-28 whitespace-nowrap">
                <h2 className="typography-label-1-medium desktop:typography-title-1-bold">
                  <Lines lines={title} />
                </h2>
                <p className="typography-caption-3-regular desktop:typography-body-2-regular desktop:mt-10 mt-8">
                  <Lines lines={Array.isArray(text) ? text : text[layout]} />
                </p>
              </div>
              {/* 카드 마우스 효과는 카드 전체에 걸려 있어, 안의 그림은 길게 눌러도 사진 미리보기가 뜨지 않게 함 */}
              <div aria-hidden="true" className="pointer-events-none">
                <Demo />
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}

function Lines({ lines }: { lines: string[] }) {
  return lines.map((line, index) => (
    <span key={line}>
      {index > 0 && <br />}
      {line}
    </span>
  ));
}
