import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from '@tanstack/react-router';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { AdminLayout } from '@/components/layout/AdminLayout';
import { router as appRouter } from '@/router';
import { RouteError } from './RouteError';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

it.each([
  ['관리 화면 틀 안', true],
  ['틀 밖', false],
])(
  '%s에서 그리다 실패하면 안내로 초점을 옮기고, 다시 시도는 문서를 새로 받는다',
  async (_name, inLayout) => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const reload = vi.spyOn(window.location, 'reload').mockImplementation(() => {});
    const rootRoute = createRootRoute({
      component: () =>
        inLayout ? (
          <AdminLayout accountName="운영팀" pendingReportCount={0} onLogout={() => {}}>
            <Outlet />
          </AdminLayout>
        ) : (
          <Outlet />
        ),
    });
    const broken = createRoute({
      getParentRoute: () => rootRoute,
      path: '/',
      component: () => {
        throw new Error('내부 오류 내용');
      },
    });
    const router = createRouter({
      routeTree: rootRoute.addChildren([broken]),
      history: createMemoryHistory({ initialEntries: ['/'] }),
      defaultErrorComponent: RouteError,
    });
    render(<RouterProvider router={router} />);

    const heading = await screen.findByRole('heading', {
      level: 1,
      name: '일시적으로 화면을 불러오지 못했어요',
    });
    expect(heading).toHaveFocus();
    expect(screen.getAllByRole('main')).toHaveLength(1);
    expect(screen.queryAllByRole('navigation', { name: '관리 메뉴' })).toHaveLength(
      inLayout ? 1 : 0,
    );
    expect(screen.queryByText(/내부 오류 내용/)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '다시 시도' }));
    expect(reload).toHaveBeenCalledOnce();
  },
);

it('어드민 router의 기본 오류 화면으로 연결돼 있다', () => {
  expect(appRouter.options.defaultErrorComponent).toBe(RouteError);
});
