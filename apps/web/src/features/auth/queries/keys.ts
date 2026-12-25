/** 로그인·가입 feature의 query key(세션 확인은 여러 feature가 무효화해 `sharedKeys.session()`). 쓰는 쪽은 이 함수만 호출함 */
export const authKeys = {
  all: ['auth'] as const,
  /** 내 이용 제한 정보(회원 이용 제한 화면) */
  suspension: () => [...authKeys.all, 'suspension'] as const,
};
