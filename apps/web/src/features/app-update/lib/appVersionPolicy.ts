import type { AppVersion } from '@app/bridge';

/**
 * 이 버전·빌드보다 낮은 앱은 업데이트 모달로 막음(iOS, #577)
 * 새 버전이 App Store에서 「판매 중」이 된 뒤에 올림(심사 중에 올리면 받을 업데이트가 없음)
 * 1.2.6(iOS WebP 앨범 저장 #743, 1.2.3부터 Live Activity 수정 #669·#675) 판매 뒤 올림(#751)
 * build는 형식상 가장 작은 0이라 쉘이 어떤 빌드 번호를 보고해도 1.2.6이면 통과
 */
export const MINIMUM_APP_VERSION: AppVersion = { version: '1.2.6', build: '0' };

/**
 * 이 버전보다 낮은 앱에는 닫을 수 있는 업데이트 안내를 띄움(#849). 빌드 번호는 보지 않음
 * 최소 버전과 같은 원칙으로 App Store 「판매 중」이 된 뒤에 올림. 최소 버전과 같으면 아무도 안내를 보지 않음
 * 1.3.0(사진함 업로드 개선 #798) 판매 뒤 올림(2026-12-22)
 */
export const LATEST_APP_VERSION = '1.3.0';

/** `getAppVersion`이 없는 마지막 앱(1.1.1 빌드 1). 이전 쉘은 이 버전으로 보고 비교 */
export const LAST_LEGACY_APP_VERSION: AppVersion = { version: '1.1.1', build: '1' };

/** `1.2` 같은 짧은 표기는 빈 자리를 0으로 보고 앞자리부터 비교 */
const compareVersions = (a: string, b: string) => {
  const left = a.split('.').map(Number);
  const right = b.split('.').map(Number);
  for (let index = 0; index < 3; index += 1) {
    const diff = (left[index] ?? 0) - (right[index] ?? 0);
    if (diff !== 0) return Math.sign(diff);
  }
  return 0;
};

/** 앱 버전(이전 쉘은 `legacy`)이 최소 버전보다 낮은지 */
export const isUpdateRequired = (app: AppVersion | 'legacy', minimum = MINIMUM_APP_VERSION) => {
  const installed = app === 'legacy' ? LAST_LEGACY_APP_VERSION : app;
  const byVersion = compareVersions(installed.version, minimum.version);
  return byVersion < 0 || (byVersion === 0 && Number(installed.build) < Number(minimum.build));
};

/** 앱 버전(이전 쉘은 `legacy`)이 최신 버전보다 낮은지. 강제 업데이트 대상인지는 따로 판정 */
export const isUpdateAvailable = (app: AppVersion | 'legacy', latest: string) =>
  compareVersions((app === 'legacy' ? LAST_LEGACY_APP_VERSION : app).version, latest) < 0;
