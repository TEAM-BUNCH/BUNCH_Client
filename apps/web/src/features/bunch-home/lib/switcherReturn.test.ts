import { beforeEach, describe, expect, it } from 'vitest';
import {
  cancelSwitcherReturn,
  requestSwitcherReturn,
  takeSwitcherReturn,
  touchSwitcherReturn,
} from './switcherReturn';

/** 뒤로 가기(기록 길이는 그대로, 주소만 바뀜)가 끝날 때까지 기다림 */
const goBack = (steps = 1) =>
  new Promise<void>((resolve) => {
    window.addEventListener('popstate', () => resolve(), { once: true });
    window.history.go(-steps);
  });

/** 전환 시트를 연 화면에서 안내를 거쳐 지정·삭제 화면으로 감(그 화면이 그려지며 기록 길이를 적음) */
const leaveTo = (path: string) => {
  window.history.pushState({}, '', path);
  touchSwitcherReturn();
};

describe('switcherReturn', () => {
  beforeEach(() => {
    takeSwitcherReturn();
    window.history.pushState({}, '', '/bunch');
  });

  it('지정 화면에서 뒤로 돌아오면 한 번만 꺼낸다', async () => {
    requestSwitcherReturn();
    leaveTo('/bunch/menu/leave');
    await goBack();

    expect(takeSwitcherReturn()).toBe(true);
    expect(takeSwitcherReturn()).toBe(false);
  });

  it('삭제 안내 → 확인까지 갔다가 두 번 뒤로 돌아와도 꺼낸다', async () => {
    requestSwitcherReturn();
    leaveTo('/bunch/menu/delete');
    leaveTo('/bunch/menu/delete/confirm');
    await goBack(2);

    expect(takeSwitcherReturn()).toBe(true);
  });

  it('처리가 끝나 지웠으면 꺼내지 않는다', async () => {
    requestSwitcherReturn();
    leaveTo('/bunch/menu/leave');
    cancelSwitcherReturn();
    await goBack();

    expect(takeSwitcherReturn()).toBe(false);
  });

  it('다른 화면에서 꺼내면 열지 않고 표시만 지운다', () => {
    requestSwitcherReturn();
    leaveTo('/bunch/menu/leave');
    window.history.pushState({}, '', '/photos');

    expect(takeSwitcherReturn()).toBe(false);
    expect(takeSwitcherReturn()).toBe(false);
  });

  it('지정 화면에서 앞으로 이동해 같은 화면에 다시 오면(기록이 늘어남) 열지 않는다', () => {
    requestSwitcherReturn();
    leaveTo('/bunch/menu/leave');
    window.history.pushState({}, '', '/bunch');

    expect(takeSwitcherReturn()).toBe(false);
  });
});
