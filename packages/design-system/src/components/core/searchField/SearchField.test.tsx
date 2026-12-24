import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { SearchField } from './SearchField';

describe('SearchField', () => {
  it('search landmark 안에 안내 문구가 있는 입력창을 그리고 검색 아이콘은 장식이다', () => {
    const { container } = render(<SearchField aria-label="게시글 검색" />);

    expect(screen.getByRole('search')).toBeTruthy();
    expect(screen.getByRole('searchbox', { name: '게시글 검색' }).getAttribute('placeholder')).toBe(
      '글, 제목, 내용을 입력해주세요.',
    );
    expect(screen.queryByRole('button')).toBeNull();
    expect(container.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
  });

  it('Enter로 입력값과 함께 onSearch를 호출한다', async () => {
    const user = userEvent.setup();
    const onSearch = vi.fn();
    render(<SearchField aria-label="검색어" onSearch={onSearch} />);

    await user.type(screen.getByRole('searchbox'), '부산{Enter}');
    expect(onSearch).toHaveBeenLastCalledWith('부산');
  });

  // 실제 표시 결과는 e2e/storybook/a11y.spec.ts 「SearchField 포커스 테두리」에서 확인
  it('포커스 테두리·안내 문구 숨김 클래스를 form과 입력창에 붙인다', () => {
    render(<SearchField />);

    const form = screen.getByRole('search');
    expect(form.className).toContain('focus-within:outline-1');
    expect(form.className).toContain(
      'not-forced-colors:in-data-[input=pointer]:focus-within:outline-none',
    );
    expect(screen.getByRole('searchbox').className).toContain('focus:placeholder:text-transparent');
  });
});

describe('SearchField 지우기 버튼', () => {
  it('onClear가 없으면 입력값이 있어도 지우기 버튼이 없다(장소 검색 시트)', async () => {
    const user = userEvent.setup();
    render(<SearchField />);

    await user.type(screen.getByRole('searchbox'), '부산');
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('비제어: 입력하면 버튼이 생기고 누르면 입력창을 비운 뒤 onClear를 호출하고 포커스를 되돌린다', async () => {
    const user = userEvent.setup();
    const onClear = vi.fn();
    render(<SearchField onClear={onClear} />);
    const input = screen.getByRole<HTMLInputElement>('searchbox');

    expect(screen.queryByRole('button', { name: '검색어 지우기' })).toBeNull();
    await user.type(input, '산책');
    await user.click(screen.getByRole('button', { name: '검색어 지우기' }));

    expect(onClear).toHaveBeenCalledTimes(1);
    expect(input.value).toBe('');
    expect(document.activeElement).toBe(input);
    expect(screen.queryByRole('button', { name: '검색어 지우기' })).toBeNull();
  });

  it('비제어: defaultValue가 있으면 처음부터 버튼을 보이고 다 지우면 숨긴다', async () => {
    const user = userEvent.setup();
    render(<SearchField defaultValue="산" onClear={vi.fn()} />);

    expect(screen.getByRole('button', { name: '검색어 지우기' })).toBeTruthy();
    await user.type(screen.getByRole('searchbox'), '{Backspace}');
    expect(screen.queryByRole('button', { name: '검색어 지우기' })).toBeNull();
  });

  it('비제어: 기본값을 X로 지운 뒤 form을 reset하면 되돌아온 값에 맞춰 버튼을 다시 보인다', async () => {
    const user = userEvent.setup();
    render(<SearchField defaultValue="산책" onClear={vi.fn()} />);
    const input = screen.getByRole<HTMLInputElement>('searchbox');

    await user.click(screen.getByRole('button', { name: '검색어 지우기' }));
    expect(screen.queryByRole('button', { name: '검색어 지우기' })).toBeNull();

    act(() => input.form?.reset());
    expect(input.value).toBe('산책');
    expect(await screen.findByRole('button', { name: '검색어 지우기' })).toBeTruthy();
  });

  it('비제어: reset이 값을 되돌리지 않으면(상위에서 취소) 비운 값 기준으로 버튼 숨김을 유지한다', async () => {
    const user = userEvent.setup();
    render(<SearchField defaultValue="산책" onClear={vi.fn()} />);
    const input = screen.getByRole<HTMLInputElement>('searchbox');

    await user.click(screen.getByRole('button', { name: '검색어 지우기' }));
    // happy-dom의 reset()은 취소와 무관하게 값을 먼저 되돌려, 값 복원 없는 reset 이벤트만 보냄(취소된 reset과 같은 결과)
    act(() => {
      input.form?.dispatchEvent(new Event('reset', { bubbles: true, cancelable: true }));
    });
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)));

    expect(input.value).toBe('');
    expect(screen.queryByRole('button', { name: '검색어 지우기' })).toBeNull();
  });

  it('제어: value 기준으로 버튼을 보이고 값 비우기는 호출자가 한다', async () => {
    const user = userEvent.setup();
    const onClear = vi.fn();
    const { rerender } = render(
      <SearchField
        value="산책"
        onChange={() => {}}
        onClear={onClear}
        clearLabel="번치 검색어 지우기"
      />,
    );

    await user.click(screen.getByRole('button', { name: '번치 검색어 지우기' }));
    expect(onClear).toHaveBeenCalledTimes(1);
    expect(screen.getByRole<HTMLInputElement>('searchbox').value).toBe('산책');

    rerender(<SearchField value="" onChange={() => {}} onClear={onClear} />);
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('비활성·읽기 전용이면 값이 있어도 버튼이 없다', () => {
    const { rerender } = render(<SearchField value="산책" readOnly onClear={vi.fn()} />);
    expect(screen.queryByRole('button')).toBeNull();

    rerender(<SearchField value="산책" onChange={() => {}} disabled onClear={vi.fn()} />);
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('입력 중 onChange는 그대로 호출한다', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<SearchField onChange={onChange} onClear={vi.fn()} />);

    await user.type(screen.getByRole('searchbox'), '부');
    expect(onChange).toHaveBeenCalledTimes(1);
  });
});

describe('SearchField disabled', () => {
  it('disabled면 입력창이 비활성이다', () => {
    render(<SearchField disabled />);

    expect(screen.getByRole('searchbox', { name: '검색어' }).hasAttribute('disabled')).toBe(true);
  });
});
