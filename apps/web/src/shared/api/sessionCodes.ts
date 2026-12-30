/** 재발급 응답의 「쿠키가 하나도 없음」(BFF·브라우저 클라이언트·가짜 서버가 함께 씀). 이 답이면 세션 확인 없이 비로그인 */
export const NO_SESSION_CODE = 'BFF_NO_SESSION';

/** 이용 제한된 회원의 요청을 서버가 거절할 때의 코드(403, 제한 정보 조회·로그아웃·탈퇴 등 예외 경로 밖 모든 요청, 기능명세서 1.6.1) */
export const MEMBER_SUSPENDED_CODE = 'USER_008';

/** 이용 제한된 번치 명의의 요청을 서버가 거절할 때의 코드(403, 기능명세서 5.2.6). 어느 번치인지는 응답에 없음 */
export const BUNCH_SUSPENDED_CODE = 'BUNCH_012';
