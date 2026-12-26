/**
 * 이용 제한 안내 → 관리자 지정·삭제 화면에서 뒤로 돌아오면 전환 시트를 다시 열기 위한 표시(5.2.5)
 * 주소와 기록 길이가 같을 때만 엶(뒤로 가기는 길이 그대로, 다른 화면 이동은 길이 증가)
 */
let pending: { path: string; historyLength: number } | null = null;

export const requestSwitcherReturn = () => {
  pending = { path: window.location.pathname, historyLength: window.history.length };
};

/** 지정·삭제 화면이 그려질 때 기록 길이 갱신 */
export const touchSwitcherReturn = () => {
  if (pending) pending = { ...pending, historyLength: window.history.length };
};

export const cancelSwitcherReturn = () => {
  pending = null;
};

/** 뒤로 돌아왔으면 true(표시는 항상 지움) */
export const takeSwitcherReturn = () => {
  const requested = pending;
  pending = null;
  if (requested === null) return false;
  return (
    requested.path === window.location.pathname && requested.historyLength === window.history.length
  );
};
