import { nativeShellTab } from '@/shared/bridge/client';
import { createListeners } from '@/shared/lib/listeners';
import { onPersistedStorageCleared, STORAGE_PREFIX } from '@/shared/query/persistence';

// 로그아웃하면 지워져 다음 회원에게 넘어가지 않음
const STORAGE_KEY = `${STORAGE_PREFIX}no-available-bunch-confirmed`;
const { subscribe: subscribeLocal, emit } = createListeners();
let confirmedHere: string | null = null;
// 용량이 차면 쓰기만 실패하고 읽기는 빈 값을 줌
let saveFailed = false;

const readShared = () => {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return confirmedHere;
  }
};

/**
 * 옮겨 갈 번치가 없는 이용 제한 안내를 이번 실행에서 확인했는지(5.2.6은 한 번만, 그 뒤로는 5.2.7 화면)
 * 확인할 때의 지금 번치 ID를 담아, 목록을 아직 못 받은 다른 탭도 같은 번치면 바로 5.2.7 화면을 그림
 * iOS 앱은 탭마다 WebView라 localStorage로 함께 쓰고, 나머지는 문서가 곧 한 번의 실행이라 메모리에 둠
 */
export const noAvailableBunch = {
  subscribe: (listener: () => void) => {
    const unsubscribe = subscribeLocal(listener);
    const onStorage = ({ key }: StorageEvent) => {
      // 다른 탭이 기록을 바꿨으면 이 탭의 메모리 값 대신 저장소를 따름
      if (key === STORAGE_KEY) saveFailed = false;
      listener();
    };
    window.addEventListener('storage', onStorage);
    return () => {
      unsubscribe();
      window.removeEventListener('storage', onStorage);
    };
  },
  /** 확인한 때의 지금 번치 ID, 확인하지 않았으면 null */
  confirmedBunchId: () => (nativeShellTab() === null || saveFailed ? confirmedHere : readShared()),
  setConfirmed: (bunchId: string | null) => {
    if (noAvailableBunch.confirmedBunchId() === bunchId) return;
    confirmedHere = bunchId;
    if (nativeShellTab() !== null) {
      try {
        if (bunchId !== null) localStorage.setItem(STORAGE_KEY, bunchId);
        else localStorage.removeItem(STORAGE_KEY);
        saveFailed = false;
      } catch {
        // 저장하지 못하면 이 탭에서만 기억
        saveFailed = true;
      }
    }
    emit();
  },
  /** 앱을 켤 때 처음 뜨는 WebView(탭 WebView가 아님)가 지난 실행의 확인을 지움 */
  forgetLastLaunch: () => {
    if (nativeShellTab() !== null) return;
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // 저장소를 쓸 수 없으면 지울 값도 없음
    }
  },
};

// 세션이 끝나면 메모리의 확인도 비워 다음 회원에게 넘어가지 않게 함
onPersistedStorageCleared(() => {
  confirmedHere = null;
  saveFailed = false;
  emit();
});
