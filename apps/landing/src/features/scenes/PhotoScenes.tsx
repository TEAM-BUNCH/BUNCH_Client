import type { StageLayout } from './lib/stage';
import { BundleScene } from './bundleSteps/BundleScene';
import { CarouselScene } from './carousel/CarouselScene';
import { useCardStrip } from './carousel/useCardStrip';
import { CtaScene } from './cta/CtaScene';
import { DailyScene } from './daily/DailyScene';
import { FeatureScene } from './featureCards/FeatureScene';
import { IntroPhoto } from './intro/IntroPhoto';
import { PeopleScene } from './people/PeopleScene';
import { PopScene } from './popCards/PopScene';
import { RingScene } from './ring/RingScene';
import { VideoScene } from './video/VideoScene';

type PhotoScenesProps = { layout: StageLayout; getStep: () => number };

/** 로고 뒤에 이어지는 02~10 장면. 캐러셀이 멈춘 자리의 사진이 03의 팝 카드가 됨 */
export function PhotoScenes({ layout, getStep }: PhotoScenesProps) {
  const strip = useCardStrip(layout, getStep);

  return (
    <>
      <CarouselScene layout={layout} strip={strip} />
      <IntroPhoto layout={layout} />
      <PopScene layout={layout} activeIndex={strip.activeIndex} isNear={strip.isNear} />
      <RingScene layout={layout} getStep={getStep} />
      <VideoScene layout={layout} getStep={getStep} />
      <FeatureScene layout={layout} />
      <BundleScene layout={layout} />
      <DailyScene layout={layout} />
      <PeopleScene layout={layout} />
      <CtaScene layout={layout} getStep={getStep} />
    </>
  );
}
