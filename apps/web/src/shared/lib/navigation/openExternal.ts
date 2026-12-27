import { isNativeShell } from '@/shared/bridge/client';

/**
 * 외부 주소 열기: 쉘은 같은 WebView 이동을 쉘이 가로채 앱(없으면 브라우저)으로 열고, 브라우저는 새 탭
 * https 주소만 열고 그 밖(javascript: 등)은 무시(쉘에서는 앱 출처에서 실행될 수 있음)
 * 열지 않았으면 false(`noopener` 새 탭은 열려도 창 참조가 null이라 팝업 차단은 구분할 수 없음)
 */
export const openExternal = (url: string): boolean => {
  if (!URL.canParse(url) || new URL(url).protocol !== 'https:') return false;
  if (isNativeShell()) window.location.assign(url);
  else window.open(url, '_blank', 'noopener,noreferrer');
  return true;
};
