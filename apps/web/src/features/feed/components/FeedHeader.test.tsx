import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { FeedHeader } from './FeedHeader';

const props = {
  onLogoClick: () => {},
  searchHref: '/search',
  notificationsHref: '/n',
  bunchHomeHref: '/bunch',
};
const viewer = { bunchId: 'b', name: '여행가조' };

describe('FeedHeader', () => {
  it('번치 검색 · 로고 · 알림 · 번치 이미지 순서로 둔다', () => {
    const { container } = render(<FeedHeader {...props} viewer={viewer} viewerPending={false} />);

    const search = screen.getByRole('link', { name: '번치 검색' });
    expect(search).toHaveAttribute('href', '/search');
    // 아이콘은 장식이라 링크 이름만 읽힘
    expect(search.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');

    // 문서 순서 = 초점 순서
    const order = [...container.querySelectorAll('a, button')].map((el) =>
      el.getAttribute('aria-label'),
    );
    expect(order).toEqual(['번치 검색', 'BUNCH, 맨 위로', '알림', '여행가조 번치 홈']);
  });

  it('로고를 누르면 맨 위로 동작을 부른다', async () => {
    const onLogoClick = vi.fn();
    render(
      <FeedHeader {...props} onLogoClick={onLogoClick} viewer={viewer} viewerPending={false} />,
    );

    await userEvent.click(screen.getByRole('button', { name: 'BUNCH, 맨 위로' }));
    expect(onLogoClick).toHaveBeenCalledOnce();
  });

  it('소속 번치가 없으면 검색과 로고는 두고 알림·번치 이미지만 숨긴다', () => {
    render(<FeedHeader {...props} viewer={null} viewerPending={false} />);

    expect(screen.getByRole('link', { name: '번치 검색' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'BUNCH, 맨 위로' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /알림/ })).toBeNull();
    expect(screen.queryByRole('link', { name: /번치 홈/ })).toBeNull();
  });

  it('내 정보를 받는 중에는 번치 이미지 자리에 회색 원, 읽지 않은 알림은 링크 이름으로 알린다', () => {
    render(<FeedHeader {...props} viewer={undefined} viewerPending hasUnreadNotifications />);

    expect(screen.getByRole('link', { name: '번치 검색' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '알림, 읽지 않은 알림 있음' })).toHaveAttribute(
      'href',
      '/n',
    );
    expect(screen.getByTestId('feed-bunch-placeholder')).toHaveAttribute('aria-hidden', 'true');
  });

  it('내 정보를 못 받으면 번치 이미지 자리를 비우고, 읽지 않은 알림이 있을 때만 점 있는 종을 쓴다', () => {
    const { rerender } = render(<FeedHeader {...props} viewer={undefined} viewerPending={false} />);
    expect(screen.getByRole('link', { name: '알림' }).querySelector('circle')).toBeNull();
    expect(screen.queryByRole('link', { name: /번치 홈/ })).toBeNull();
    expect(screen.queryByTestId('feed-bunch-placeholder')).toBeNull();

    rerender(
      <FeedHeader {...props} viewer={viewer} viewerPending={false} hasUnreadNotifications />,
    );
    const link = screen.getByRole('link', { name: '알림, 읽지 않은 알림 있음' });
    expect(link.querySelector('circle')).not.toBeNull();
    expect(screen.getByRole('link', { name: '여행가조 번치 홈' })).toHaveAttribute(
      'href',
      '/bunch',
    );
  });
});
