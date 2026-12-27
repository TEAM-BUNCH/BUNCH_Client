import { useEffect } from 'react';

/**
 * 페이지 아래쪽 절반에서만 끝을 넘겨 당기는 움직임(iOS 바운스)을 막음.
 * 위아래를 나눠 줄 수 없는 설정이라 위치로 켜고 끔. 맨 위의 당겨서 새로고침 유지
 */
export function useBottomOverscrollLock() {
  useEffect(() => {
    const root = document.documentElement;

    const update = () => {
      const maxY = root.scrollHeight - window.innerHeight;
      root.style.overscrollBehaviorY = window.scrollY > maxY / 2 ? 'none' : '';
    };

    update();
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    return () => {
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
      root.style.overscrollBehaviorY = '';
    };
  }, []);
}
