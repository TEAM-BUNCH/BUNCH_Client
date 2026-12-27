import type { StageLayout } from '@/lib/stageLayout';
import { IntroPhoto } from '../01-intro/IntroPhoto';
import { CarouselScene } from '../02-carousel/CarouselScene';
import { useCardStrip } from '../02-carousel/useCardStrip';
import { PopScene } from '../03-hero/PopScene';
import { RingScene } from '../04-ring/RingScene';
import { VideoScene } from '../05-video/VideoScene';
import { FeatureScene } from '../06-features/FeatureScene';
import { BundleScene } from '../07-steps/BundleScene';
import { DailyScene } from '../08-daily/DailyScene';
import { PeopleScene } from '../09-people/PeopleScene';
import { CtaScene } from '../10-cta/CtaScene';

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
