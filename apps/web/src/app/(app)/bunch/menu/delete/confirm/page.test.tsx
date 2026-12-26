import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import BunchDeleteConfirmPage, { metadata } from './page';

vi.mock('@/features/bunch-home/components', () => ({
  BunchDelete: ({ targetId, fromSwitcher }: { targetId?: string; fromSwitcher?: boolean }) => (
    <div data-testid="bunch-delete">
      {targetId ?? '(없음)'}
      {fromSwitcher ? ' 전환 시트' : ''}
    </div>
  ),
}));

const renderPage = async (bunch?: string | string[], from?: string) =>
  BunchDeleteConfirmPage({
    searchParams: Promise.resolve({
      ...(bunch === undefined ? {} : { bunch }),
      ...(from === undefined ? {} : { from }),
    }),
  });

describe('/bunch/menu/delete/confirm page', () => {
  it('전환 경계(data-ssgoi-transition)를 확인 경로로 지정한다', async () => {
    expect((await renderPage('1')).props).toMatchObject({
      'data-ssgoi-transition': '/bunch/menu/delete/confirm',
    });
  });

  it('주소의 번치를 삭제 대상으로 넘긴다', async () => {
    render(await renderPage('1'));

    expect(screen.getByTestId('bunch-delete')).toHaveTextContent(/^1$/);
  });

  it('전환 시트에서 왔다는 표시(from=switcher)를 넘긴다', async () => {
    render(await renderPage('1', 'switcher'));

    expect(screen.getByTestId('bunch-delete')).toHaveTextContent('1 전환 시트');
  });

  it('대상 없이 from=switcher만 오면 일반 흐름으로 넘긴다(지금 번치와 비교)', async () => {
    const { unmount } = render(await renderPage(undefined, 'switcher'));
    expect(screen.getByTestId('bunch-delete')).toHaveTextContent(/^\(없음\)$/);
    unmount();

    render(await renderPage('', 'switcher'));
    expect(screen.getByTestId('bunch-delete')).toHaveTextContent(/^\(없음\)$/);
  });

  it('대상이 없거나 여러 개면 대상 없이 넘긴다(화면이 안내로 돌려보냄)', async () => {
    const { unmount } = render(await renderPage());
    expect(screen.getByTestId('bunch-delete')).toHaveTextContent('(없음)');
    unmount();

    render(await renderPage(['1', '2']));
    expect(screen.getByTestId('bunch-delete')).toHaveTextContent('(없음)');
  });

  it('검색에서 제외한다', () => {
    expect(metadata.robots).toEqual({ index: false });
  });
});
