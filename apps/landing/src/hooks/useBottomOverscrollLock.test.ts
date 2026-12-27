import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useBottomOverscrollLock } from './useBottomOverscrollLock';

const PAGE_HEIGHT = 5000;
const VIEW_HEIGHT = 1000;

const scrollToY = (y: number) => {
  act(() => {
    vi.spyOn(window, 'scrollY', 'get').mockReturnValue(y);
    window.dispatchEvent(new Event('scroll'));
  });
};

describe('useBottomOverscrollLock', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    document.documentElement.style.overscrollBehaviorY = '';
  });

  const setup = () => {
    vi.spyOn(document.documentElement, 'scrollHeight', 'get').mockReturnValue(PAGE_HEIGHT);
    vi.spyOn(window, 'innerHeight', 'get').mockReturnValue(VIEW_HEIGHT);
    scrollToY(0);
    return renderHook(() => useBottomOverscrollLock());
  };

  it('페이지 위쪽 절반에서는 바운스를 막지 않는다', () => {
    setup();
    scrollToY(1000);
    expect(document.documentElement.style.overscrollBehaviorY).toBe('');
  });

  it('아래쪽 절반에서 막고 다시 올라가면 푼다', () => {
    setup();
    scrollToY(3000);
    expect(document.documentElement.style.overscrollBehaviorY).toBe('none');
    scrollToY(500);
    expect(document.documentElement.style.overscrollBehaviorY).toBe('');
  });

  it('언마운트하면 설정을 되돌린다', () => {
    const { unmount } = setup();
    scrollToY(4000);
    unmount();
    expect(document.documentElement.style.overscrollBehaviorY).toBe('');
  });
});
