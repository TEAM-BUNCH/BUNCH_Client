import type * as DesignSystem from '@app/design-system';
import type { ReactNode } from 'react';
import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ScreenOverlayProps } from '@/shared/hooks/overlay/useScreenOverlay';
import { useFollowCancelSheet } from '@/shared/hooks/overlay/useFollowCancelSheet';

const toast = vi.hoisted(() => vi.fn());
vi.mock('@app/design-system', async (importOriginal) => ({
  ...(await importOriginal<typeof DesignSystem>()),
  toast,
}));

// 시트를 그리지 않고 확인·닫힘 완료를 직접 일으킴
type Opened = {
  render: (_props: ScreenOverlayProps, _close: () => void) => ReactNode;
  onClosed: () => void;
};
const opened: Opened[] = [];
vi.mock('@/shared/hooks/overlay/useScreenOverlay', () => ({
  useScreenOverlay: () => (render: Opened['render'], onClosed: () => void) => {
    opened.push({ render, onClosed });
  },
}));

const bunch = { name: '캠핑러버', imageSrc: '/bunch.png', isPrivate: false };

const confirm = ({ render }: Opened) => {
  const sheet = render(
    { open: true, onOpenChange: () => {}, onOpenChangeComplete: () => {} },
    () => {},
  ) as { props: { onConfirm: () => void } };
  act(() => sheet.props.onConfirm());
};

const openSheet = () => {
  const unfollow = vi.fn(() => Promise.resolve());
  const hook = renderHook(() => useFollowCancelSheet());
  act(() => hook.result.current(bunch, 'following', unfollow));
  return { ...hook, unfollow, sheet: opened.at(-1)! };
};

afterEach(() => {
  opened.length = 0;
  vi.clearAllMocks();
});

describe('useFollowCancelSheet', () => {
  it('확인하면 시트가 다 닫힌 뒤 취소를 보내고 토스트를 띄운다', async () => {
    const { unfollow, sheet } = openSheet();

    confirm(sheet);
    expect(unfollow).not.toHaveBeenCalled();
    act(() => sheet.onClosed());
    await Promise.resolve();

    expect(unfollow).toHaveBeenCalledTimes(1);
    expect(toast).toHaveBeenCalledWith('캠핑러버 번치 팔로우를 취소했어요.');
  });

  it('확인한 뒤 다 닫히기 전에 화면을 떠나도 취소를 한 번 보낸다', () => {
    const { unfollow, sheet, unmount } = openSheet();

    confirm(sheet);
    unmount();

    expect(unfollow).toHaveBeenCalledTimes(1);
  });

  it('다 닫혀 보낸 뒤 화면을 떠나도 다시 보내지 않는다', () => {
    const { unfollow, sheet, unmount } = openSheet();

    confirm(sheet);
    act(() => sheet.onClosed());
    unmount();

    expect(unfollow).toHaveBeenCalledTimes(1);
  });

  it('확인하지 않고 닫거나 화면을 떠나면 보내지 않는다', () => {
    const { unfollow, sheet, unmount } = openSheet();

    act(() => sheet.onClosed());
    unmount();

    expect(unfollow).not.toHaveBeenCalled();
  });
});
