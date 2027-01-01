import { APP_PATHS } from '@/shared/constants/paths';
import type { SignupTermsDocumentId } from './terms';

// 로그인·인트로·이용 제한 화면은 쉘이 뒤로 가기를 막음
// (apps/mobile-shell/src/web-view/web-url.ts `NO_BACK_PATHS`에 같은 문자열, 바꾸면 함께 바꿈)
export const LOGIN_PATH = APP_PATHS.login;
/** 앱을 처음 실행한 사람에게만 보이는 인트로와 온보딩 가이드 */
export const INTRO_PATH = '/intro';
/** 회원 이용 제한 화면(기능명세서 1.6.1). 하단 탭·헤더·뒤로가기 없음 */
export const SUSPENDED_PATH = '/suspended';
/** 이용 제한 화면의 「서비스 이용약관 보기」가 여는 원문(MY 약관 원문과 같은 화면, 1.6.2). MY `MY_PATHS.termsOfService`와 같은 값 */
export const SERVICE_TERMS_PATH = '/my/terms/service';
/** 이용 제한 화면의 「탈퇴하기」가 여는 탈퇴 안내(MY 탈퇴 안내와 같은 화면, 1.6.2). 그 아래 관리자 권한 넘기기 화면도 함께 열림 */
export const WITHDRAWAL_PATH = APP_PATHS.withdrawal;

export const SIGNUP_PATHS = {
  terms: '/signup/terms',
  profile: '/signup/profile',
  termsDocument: (documentId: SignupTermsDocumentId) => `/signup/terms/${documentId}`,
} as const;

/** 화면 전환 규칙(`AppTransitions`)이 쓰는 화면 id. 원문 화면은 약관마다 주소가 달라도 하나로 취급 */
export const SIGNUP_TRANSITION_IDS = {
  termsDocument: '/signup/terms/document',
} as const;
