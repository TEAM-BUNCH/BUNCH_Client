import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import NotFound, { metadata } from './not-found';

describe('랜딩 404', () => {
  it('찾을 수 없다는 제목과 첫 화면으로 가는 링크를 보여 주고 검색에서 뺀다', () => {
    render(<NotFound />);

    expect(
      screen.getByRole('heading', { level: 1, name: '페이지를 찾을 수 없어요' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '첫 화면으로 가기' })).toHaveAttribute('href', '/');
    expect(metadata.robots).toEqual({ index: false });
  });
});
