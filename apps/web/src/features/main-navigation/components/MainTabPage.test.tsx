import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { MainTabPage } from './MainTabPage';

describe('MainTabPage', () => {
  it('탭 화면 표식을 달아 화면 끝까지 그리는 화면이 탭에서 들어올 때 기다리지 않게 한다', () => {
    const { container } = render(<MainTabPage tab="bunch">본문</MainTabPage>);

    const page = container.firstElementChild;
    expect(page).toHaveAttribute('data-main-tab-page');
    expect(page).toHaveAttribute('data-ssgoi-transition', '/bunch');
  });
});
