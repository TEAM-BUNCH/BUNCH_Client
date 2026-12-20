import type { StageLayout } from './lib/stage';
import { CarouselScene } from './carousel/CarouselScene';
import { useCardStrip } from './carousel/useCardStrip';
import { IntroPhoto } from './intro/IntroPhoto';
import { PopScene } from './popCards/PopScene';
import { RingScene } from './ring/RingScene';

type PhotoScenesProps = { layout: StageLayout; getStep: () => number };

/** 같은 사진이 이어지는 02~04 장면. 캐러셀이 멈춘 자리의 사진이 03의 팝 카드가 됨 */
export function PhotoScenes({ layout, getStep }: PhotoScenesProps) {
  const strip = useCardStrip(layout, getStep);

  return (
    <>
      <CarouselScene layout={layout} strip={strip} />
      <IntroPhoto layout={layout} />
      <PopScene layout={layout} activeIndex={strip.activeIndex} isNear={strip.isNear} />
      <RingScene layout={layout} getStep={getStep} />
    </>
  );
}
