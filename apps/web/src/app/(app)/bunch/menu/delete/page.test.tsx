import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import BunchDeletePage, { metadata } from './page';

vi.mock('@/features/bunch-home/components', () => ({
  BunchDelete: ({ targetId, fromSwitcher }: { targetId?: string; fromSwitcher?: boolean }) => (
    <div data-testid="bunch-delete">
      {targetId ?? '(지금 번치)'}
      {fromSwitcher ? ' 전환 시트' : ''}
    </div>
  ),
}));

const renderPage = async (bunch?: string) =>
  BunchDeletePage({ searchParams: Promise.resolve(bunch === undefined ? {} : { bunch }) });

describe('/bunch/menu/delete page', () => {
  it('전환 경계(data-ssgoi-transition)를 삭제 안내 경로로 지정한다', async () => {
    expect((await renderPage()).props).toMatchObject({
      'data-ssgoi-transition': '/bunch/menu/delete',
    });
  });

  it('주소에 번치가 없으면 지금 번치의 삭제 안내를 그린다', async () => {
    render(await renderPage());

    expect(screen.getByTestId('bunch-delete')).toHaveTextContent(/^\(지금 번치\)$/);
  });

  it('주소의 번치는 전환 시트에서 온 대상으로 넘긴다', async () => {
    render(await renderPage('7'));

    expect(screen.getByTestId('bunch-delete')).toHaveTextContent('7 전환 시트');
  });

  it('검색에서 제외한다', () => {
    expect(metadata.robots).toEqual({ index: false });
  });
});
