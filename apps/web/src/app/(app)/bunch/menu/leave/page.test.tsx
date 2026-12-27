import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import BunchLeavePage, { metadata } from './page';

vi.mock('@/features/bunch-home/components', () => ({
  BunchLeave: ({ targetId }: { targetId?: string }) => (
    <div data-testid="bunch-leave">{targetId ?? '(지금 번치)'}</div>
  ),
}));

const renderPage = async (bunch?: string | string[]) =>
  BunchLeavePage({ searchParams: Promise.resolve(bunch === undefined ? {} : { bunch }) });

describe('/bunch/menu/leave page', () => {
  it('전환 경계(data-ssgoi-transition)를 나가기 경로로 지정한다', async () => {
    expect((await renderPage()).props).toMatchObject({
      'data-ssgoi-transition': '/bunch/menu/leave',
    });
  });

  it('주소에 번치가 없으면 지금 번치의 나가기 화면을 그린다', async () => {
    render(await renderPage());

    expect(screen.getByTestId('bunch-leave')).toHaveTextContent('(지금 번치)');
  });

  it('주소의 번치(전환 시트의 이용 제한된 번치)를 대상으로 넘기고, 여러 개면 넘기지 않는다', async () => {
    const { unmount } = render(await renderPage('7'));
    expect(screen.getByTestId('bunch-leave')).toHaveTextContent('7');
    unmount();

    render(await renderPage(['7', '8']));
    expect(screen.getByTestId('bunch-leave')).toHaveTextContent('(지금 번치)');
  });

  it('검색에서 제외한다', () => {
    expect(metadata.robots).toEqual({ index: false });
  });
});
