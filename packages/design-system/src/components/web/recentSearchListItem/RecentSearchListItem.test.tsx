import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { RecentSearchListItem } from './RecentSearchListItem';

const renderItem = (props: Partial<Parameters<typeof RecentSearchListItem>[0]> = {}) => {
  const onSelect = vi.fn();
  const onRemove = vi.fn();
  const utils = render(
    <RecentSearchListItem
      name="산책클럽"
      description="동네 한 바퀴 걷는 사람들"
      onSelect={onSelect}
      onRemove={onRemove}
      {...props}
    />,
  );
  return { ...utils, onSelect, onRemove };
};

describe('RecentSearchListItem', () => {
  it('줄 버튼은 이름·비공개·소개 순으로 읽히고 이미지·아이콘은 장식이다', () => {
    const { container } = renderItem({ isPrivate: true });

    expect(
      screen.getByRole('button', { name: '산책클럽 , 비공개 번치 동네 한 바퀴 걷는 사람들' }),
    ).toBeTruthy();
    expect(screen.getByTitle('산책클럽')).toBeTruthy();
    for (const svg of container.querySelectorAll('svg')) {
      expect(svg.getAttribute('aria-hidden')).toBe('true');
    }
    expect(container.querySelector('img')).toBeNull();
  });

  it('줄을 누르면 onSelect만, X를 누르면 onRemove만 호출한다', async () => {
    const user = userEvent.setup();
    const { onSelect, onRemove } = renderItem();

    await user.click(screen.getByRole('button', { name: /동네 한 바퀴/ }));
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onRemove).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: '산책클럽 최근 검색에서 지우기' }));
    expect(onRemove).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledTimes(1);
  });

  it('줄 버튼과 X 버튼은 겹치지 않는 형제라 Tab으로 따로 이동한다', async () => {
    const user = userEvent.setup();
    renderItem();
    const [target, remove] = screen.getAllByRole('button');

    expect(target?.contains(remove ?? null)).toBe(false);
    await user.tab();
    expect(document.activeElement).toBe(target);
    await user.tab();
    expect(document.activeElement).toBe(remove);
  });

  it('removeLabel·privateLabel을 바꿀 수 있고 빈 글자는 기본값으로 대체한다', () => {
    renderItem({ isPrivate: true, privateLabel: '', removeLabel: 'Remove 산책클럽' });

    expect(screen.getByRole('button', { name: 'Remove 산책클럽' })).toBeTruthy();
    expect(screen.getByText(', 비공개 번치')).toBeTruthy();
  });

  it('소개가 없으면 소개 줄을 그리지 않고 공개 번치는 자물쇠가 없다', () => {
    const { container } = renderItem({ description: undefined });

    expect(screen.queryByText('동네 한 바퀴 걷는 사람들')).toBeNull();
    expect(screen.queryByText(/비공개 번치/)).toBeNull();
    // 남는 아이콘은 X 하나
    expect(container.querySelectorAll('svg')).toHaveLength(1);
  });

  it('이미지 주소가 있으면 장식 이미지로 그린다', () => {
    const { container } = renderItem({ imageSrc: '/bunch.png' });

    expect(container.querySelector('img')?.getAttribute('alt')).toBe('');
  });
});
