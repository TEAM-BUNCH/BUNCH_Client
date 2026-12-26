import { useEffect, useRef } from 'react';

const FADE_MS = 450;

const layerOf = (photo: HTMLElement) => Number(photo.style.zIndex || 0);
const opacityOf = (photo: HTMLElement) => Number(getComputedStyle(photo).opacity);
const isFading = (photo: HTMLElement) => Boolean(photo.getAnimations?.().length);
const stopFades = (photo: HTMLElement) =>
  photo.getAnimations?.().forEach((animation) => animation.cancel());

/** 지금 투명도에서 시작하는 페이드. 끝 값은 style에 남겨 애니메이션이 끝나도 유지 */
const fade = (photo: HTMLElement, from: number, to: number, onDone: () => void) => {
  stopFades(photo);
  photo.style.opacity = String(to);
  if (typeof photo.animate !== 'function') return onDone();
  photo.animate([{ opacity: from }, { opacity: to }], {
    duration: FADE_MS * Math.abs(to - from),
  }).onfinish = onDone;
};

/**
 * 피드 카드 사진 교체. 새 사진을 맨 위로 올려 0에서 서서히 띄우고, 그 아래 사진은 손대지 않음.
 * 둘이 같이 옅어지면 폰 화면 그림의 글자가 비침. 다 뜨면 아래 사진은 숨김.
 * 띄우는 중에 또 바뀌어도 이전 사진은 하던 페이드를 아래에서 이어 감.
 * 아직 보이는 사진으로 돌아가면 층은 그대로 두고 그 위의 사진들을 걷어 내며, 돌아온 사진은 지금 투명도에서 채움
 */
export function useFeedPhotoFade(activeIndex: number) {
  const photosRef = useRef<HTMLDivElement>(null);
  const stateRef = useRef({ shown: activeIndex, top: 1 });

  useEffect(() => {
    const state = stateRef.current;
    const photos = [...(photosRef.current?.children ?? [])] as HTMLElement[];
    const next = photos[activeIndex];
    if (!next || state.shown === activeIndex) return;
    state.shown = activeIndex;

    const hideOthers = () => {
      if (state.shown !== activeIndex) return;
      photos.forEach((photo, index) => {
        if (index === activeIndex) return;
        stopFades(photo);
        photo.style.opacity = '0';
      });
    };

    const isShowing = (photo: HTMLElement) => opacityOf(photo) > 0 || isFading(photo);
    if (!isShowing(next)) {
      state.top += 1;
      next.style.zIndex = String(state.top);
      fade(next, 0, 1, hideOthers);
      return;
    }

    const above = photos.filter((photo) => layerOf(photo) > layerOf(next) && isShowing(photo));
    const fades = above.map(
      (photo) => (done: () => void) => fade(photo, opacityOf(photo), 0, done),
    );
    if (opacityOf(next) < 1 || isFading(next)) {
      fades.push((done) => fade(next, opacityOf(next), 1, done));
    }
    if (fades.length === 0) return hideOthers();
    let remaining = fades.length;
    const onDone = () => {
      remaining -= 1;
      if (remaining === 0) hideOthers();
    };
    fades.forEach((start) => start(onDone));
  }, [activeIndex]);

  return photosRef;
}
