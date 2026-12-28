/** 처리 사유(서버 enum, 신고 사유와 같은 5종) → 제한 사유 문구(기능명세서 1.6.1) */
export const SUSPENSION_REASON_TEXT = {
  SPAM: '스팸성 댓글을 반복적으로 작성했어요.',
  INAPPROPRIATE: '음란하거나 부적절한 댓글을 작성했어요.',
  HARASSMENT: '다른 사람을 괴롭히거나 욕설이 담긴 댓글을 작성했어요.',
  PERSONAL_INFORMATION: '다른 사람의 개인정보가 담긴 댓글을 작성했어요.',
  OTHER: '운영정책을 위반하는 댓글을 작성했어요.',
} as const;

export type SuspensionReason = keyof typeof SUSPENSION_REASON_TEXT;

/** 회원 이용 제한 화면 문구(기능명세서 1.6.1, Figma 13128:48987 기간제·13128:49651 영구) */
export const SUSPENSION_MESSAGES = {
  temporaryTitle: '서비스 이용이 제한되었어요',
  permanentTitle: '서비스 이용이 영구 제한되었어요',
  /** 제한 정보를 받지 못해 유형을 모를 때 낭독용 제목(화면에는 보이지 않음) */
  fallbackTitle: '서비스 이용 제한',
  permanentDescription: '운영정책 위반으로 더 이상 번치를 이용할 수 없어요.',
  temporaryScope:
    '번치의 모든 기록 및 활동 기능을 이용할 수 없어요. 제한이 해제되면 기존 기록과 함께 서비스를 다시 이용할 수 있어요.',
  permanentScope: '번치, 번들, 사진함 등 서비스 내 모든 기록 및 활동 기능을 이용할 수 없어요.',
  permanentPeriod: '영구',
  reasonHeading: '제한 사유',
  periodHeading: '제한 기간',
  scopeHeading: '제한 내용',
  termsLink: '서비스 이용약관 보기',
  inquiry: '문의하기',
  logout: '로그아웃',
  withdraw: '탈퇴하기',
  actionsLabel: '계정',
  loading: '이용 제한 정보를 불러오는 중이에요',
  // 앱을 쓰는 중 제한됐을 때의 안내 창(1.6.1)
  noticeTitle: '서비스 이용이 제한되었어요',
  noticeDescription: '운영정책 위반으로 서비스 이용이 제한되었어요. 자세한 내용을 확인해 주세요.',
  noticeConfirm: '확인',
} as const;
