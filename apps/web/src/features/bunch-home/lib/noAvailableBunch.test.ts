import { afterEach, describe, expect, it } from 'vitest';
import { clearPersistedQueryStorage } from '@/shared/query/persistence';
import { noAvailableBunch } from './noAvailableBunch';

const KEY = 'bunch-query-cache:no-available-bunch-confirmed';
const asTab = () => sessionStorage.setItem('bunch-shell-tab', 'bunch');

afterEach(() => {
  noAvailableBunch.setConfirmed(null);
  sessionStorage.clear();
  localStorage.clear();
});

describe('noAvailableBunch', () => {
  it('iOS 앱의 탭 WebView는 확인을 저장소로 함께 쓴다', () => {
    asTab();
    noAvailableBunch.setConfirmed('1');
    expect(localStorage.getItem(KEY)).toBe('1');
    noAvailableBunch.setConfirmed(null);
    expect(localStorage.getItem(KEY)).toBeNull();
    localStorage.setItem(KEY, '1');
    expect(noAvailableBunch.confirmedBunchId()).toBe('1');
  });

  it('로그아웃·탈퇴·세션 만료 때 저장본과 함께 지워진다', () => {
    asTab();
    noAvailableBunch.setConfirmed('1');
    clearPersistedQueryStorage();
    expect(noAvailableBunch.confirmedBunchId()).toBeNull();
  });

  it('탭 WebView가 아니면 이 문서에서만 기억한다', () => {
    noAvailableBunch.setConfirmed('1');
    expect(noAvailableBunch.confirmedBunchId()).toBe('1');
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it('지난 실행의 확인은 앱을 켤 때 처음 뜨는 WebView만 지운다', () => {
    localStorage.setItem(KEY, '1');
    asTab();
    noAvailableBunch.forgetLastLaunch();
    expect(noAvailableBunch.confirmedBunchId()).toBe('1');

    sessionStorage.clear();
    noAvailableBunch.forgetLastLaunch();
    expect(localStorage.getItem(KEY)).toBeNull();
  });
});
