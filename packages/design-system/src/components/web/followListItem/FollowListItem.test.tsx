import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FollowListItem } from './FollowListItem';

afterEach(cleanup);

describe('FollowListItem', () => {
  it('이름을 보여 주고 긴 이름은 title로 전체를 제공한다', () => {
    render(<FollowListItem name="야간러너스" />);

    expect(screen.getByText('야간러너스').getAttribute('title')).toBe('야간러너스');
  });

  it('비공개 계정을 자물쇠 아이콘만이 아니라 글자로도 전달한다', () => {
    const { container, rerender } = render(<FollowListItem name="야간러너스" isPrivate />);
    expect(screen.getByText('야간러너스').parentElement?.textContent).toBe(
      '야간러너스, 비공개 계정',
    );
    expect(container.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');

    rerender(<FollowListItem name="야간러너스" isPrivate privateLabel="" />);
    expect(screen.getByText(', 비공개 계정')).toBeTruthy();

    rerender(<FollowListItem name="야간러너스" />);
    expect(screen.queryByText(/비공개 계정/)).toBeNull();
  });

  it('보조 글자를 이름 아래에 보여 준다', () => {
    render(<FollowListItem name="야간러너스" meta="1일 전" />);

    expect(screen.getByText('1일 전')).toBeTruthy();
  });

  it('metaStyle 기본(timestamp)은 보조 글자가 있으면 자물쇠 원을 빼고 회색 글자다(팔로우 요청 모양 유지)', () => {
    render(<FollowListItem name="야간러너스" isPrivate meta="1일 전" />);

    const lock = screen.getByText(', 비공개 계정').parentElement;
    expect(lock?.className).not.toContain('rounded-full');
    expect(screen.getByText('1일 전').className).toContain('text-text-quaternary');
  });

  it('metaStyle description은 한 줄 소개가 있어도 자물쇠를 원 안에 두고 진한 글자다', () => {
    render(
      <FollowListItem
        name="야간러너스"
        isPrivate
        meta="산책클럽 번치가 팔로우해요"
        metaStyle="description"
      />,
    );

    const lock = screen.getByText(', 비공개 계정').parentElement;
    expect(lock?.className).toContain('rounded-full');
    expect(lock?.className).toContain('bg-surface-secondary');
    expect(screen.getByText('산책클럽 번치가 팔로우해요').className).toContain(
      'text-text-tertiary',
    );
  });

  it('onProfileClick이 있으면 이미지·이름이 버튼이고 오른쪽 동작과 따로 눌린다', () => {
    const onProfileClick = vi.fn();
    const onFollow = vi.fn();
    render(
      <FollowListItem
        name="야간러너스"
        isPrivate
        onProfileClick={onProfileClick}
        action={
          <button type="button" onClick={onFollow}>
            팔로우
          </button>
        }
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /^야간러너스.*비공개 계정$/ }));
    expect(onProfileClick).toHaveBeenCalledOnce();
    expect(onFollow).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: '팔로우' }));
    expect(onProfileClick).toHaveBeenCalledOnce();
    expect(onFollow).toHaveBeenCalledOnce();
  });

  it('onProfileClick이 없으면 이미지·이름은 버튼이 아니다', () => {
    render(<FollowListItem name="야간러너스" />);

    expect(screen.queryByRole('button')).toBeNull();
  });

  it('오른쪽 동작을 누를 수 있다', () => {
    const onApprove = vi.fn();
    render(
      <FollowListItem
        name="야간러너스"
        action={
          <button type="button" onClick={onApprove}>
            승인
          </button>
        }
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: '승인' }));

    expect(onApprove).toHaveBeenCalledOnce();
  });

  it('highlight와 처음 일치하는 글자만 굵게 두고 나머지는 Regular로 보인다', () => {
    const { container } = render(<FollowListItem name="한강런 런클럽" highlight=" 런 " />);

    // 보이는 조각은 숨기고 이름 전체를 한 번에 읽힘
    expect(screen.getByText('한강런 런클럽').className).toBe('sr-only');
    const regular = [...container.querySelectorAll('.font-normal')].map((node) => node.textContent);
    expect(regular).toEqual(['한강', ' 런클럽']);
  });

  it('highlight로 글자를 나눠도 버튼 이름은 끊기지 않는다', () => {
    render(<FollowListItem name="한강런" highlight="런" onProfileClick={() => undefined} />);

    expect(screen.getByRole('button', { name: '한강런' })).toBeTruthy();
  });

  it('이름이 자모로 나뉜(NFD) 글자여도 highlight와 일치한다', () => {
    const { container } = render(
      <FollowListItem name={'한강런'.normalize('NFD')} highlight="런" />,
    );

    const regular = [...container.querySelectorAll('.font-normal')].map((node) => node.textContent);
    expect(regular).toEqual(['한강']);
  });

  it('highlight는 영문 대소문자를 구분하지 않는다', () => {
    const { container } = render(<FollowListItem name="Night Runners" highlight="run" />);

    const regular = [...container.querySelectorAll('.font-normal')].map((node) => node.textContent);
    expect(regular).toEqual(['Night ', 'ners']);
  });

  it('highlight가 비었거나 일치하지 않으면 이름 전체가 굵게 보인다', () => {
    const { container, rerender } = render(<FollowListItem name="야간러너스" highlight="  " />);
    expect(container.querySelector('.font-normal')).toBeNull();

    rerender(<FollowListItem name="야간러너스" highlight="한강" />);
    expect(container.querySelector('.font-normal')).toBeNull();
    expect(screen.getByTitle('야간러너스').textContent).toBe('야간러너스');
  });
});
