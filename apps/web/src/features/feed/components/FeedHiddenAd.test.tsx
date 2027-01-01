import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FeedHiddenAd } from './FeedHiddenAd';

const onGone = vi.fn();
const pass = (ms: number) =>
  act(() => {
    vi.advanceTimersByTime(ms);
  });
const renderNotice = () =>
  render(
    <ul>
      <FeedHiddenAd title="플로디스튜디오" onGone={onGone} />
    </ul>,
  );
const notice = () =>
  screen.getByRole('article', { name: '광고 플로디스튜디오, 장소를 숨김 처리 했어요' });

beforeEach(() => {
  vi.useFakeTimers();
  onGone.mockClear();
});

afterEach(() => {
  vi.useRealTimers();
  document.body.replaceChildren();
});

describe('FeedHiddenAd', () => {
  it('화면 전환이 끝난 뒤 초점을 받고, 그때부터 3초 보인 뒤 접히며 사라졌다고 알린다', () => {
    const leaving = document.body.appendChild(document.createElement('div'));
    leaving.dataset.pageLeaving = '';
    renderNotice();
    pass(500);
    expect(notice()).not.toHaveFocus();

    leaving.remove();
    pass(50);
    expect(notice()).toHaveFocus();
    const item = notice().closest('li')!;
    pass(2900);
    expect(item.classList.contains('opacity-0')).toBe(false);
    pass(100);
    expect(item.classList.contains('opacity-0')).toBe(true);
    expect(onGone).not.toHaveBeenCalled();

    pass(400);
    expect(onGone).toHaveBeenCalledWith(true);
  });

  it('사용자가 이미 다른 곳으로 옮긴 초점은 가져오지 않는다', () => {
    const elsewhere = document.body.appendChild(document.createElement('button'));
    elsewhere.focus();
    renderNotice();
    pass(100);
    expect(elsewhere).toHaveFocus();

    pass(3000);
    pass(400);
    expect(onGone).toHaveBeenCalledWith(false);
  });

  it('화면 이동이 보이는 첫 요소에 준 초점은 안내로 옮긴다', () => {
    const first = document.body.appendChild(document.createElement('button'));
    first.dataset.quietFocus = '';
    first.focus();
    renderNotice();
    pass(100);

    expect(notice()).toHaveFocus();
  });
});
