import { COMMON_MESSAGES } from '@/shared/constants/messages';

/** 번치 검색 화면 문구(기능명세서 6.4, Figma 번치 검색 1~10) */
export const BUNCH_SEARCH_MESSAGES = {
  pageTitle: '번치 검색',
  inputLabel: '번치 이름 검색',
  placeholder: '번치 이름을 입력해 주세요.',
  clearInput: '검색어 지우기',
  recentTitle: '최근 검색',
  clearAll: '모두 지우기',
  clearAllLabel: '최근 검색 모두 지우기',
  removeRecent: (name: string) => `${name} 최근 검색에서 삭제`,
  recommendTitle: '추천 번치',
  emptyRecommendTitle: '이런 번치는 어때요?',
  privateBunch: '비공개 번치',
  resultsTitle: '검색 결과',
  emptyTitle: '검색 결과가 없어요',
  emptyDescription: '번치의 이름을 다시 확인하거나 다른 검색어로 검색해 보세요.',
  failedBanner: '연결이 끊겼어요. 다시 시도해주세요.',
  retry: '재시도',
  failedTitle: '검색하지 못했어요.',
  failedDescription: '네트워크 연결을 확인하고 다시 시도해 주세요.',
  /** 지금 번치가 이용 제한돼 검색이 거절됨. 이용 제한 안내 창(5.2.6)과 같은 제목 */
  suspendedTitle: '번치 이용이 제한되었어요',
  followed: COMMON_MESSAGES.followed,
  followFailed: COMMON_MESSAGES.temporaryFailure,
  noBunchTitle: '팔로우하려면 번치가 필요해요',
  noBunchDescription:
    'BUNCH에서는 번치 단위로 팔로우할 수 있어요. 새 번치를 만들거나 초대받은 번치에 참여해 보세요.',
  noBunchConfirm: '확인',
  // 아래는 화면에 없는 스크린 리더 안내(기획 원문 없음)
  searching: '검색하고 있어요',
  resultCount: (count: number, more: boolean) =>
    more ? `검색 결과 ${count}개 이상` : `검색 결과 ${count}개`,
  moreLoading: '검색 결과를 더 불러오고 있어요',
  moreFailed: '검색 결과를 더 불러오지 못했어요. 다시 스크롤하면 이어서 불러와요',
  deleteFailed: COMMON_MESSAGES.temporaryFailure,
  followRequested: COMMON_MESSAGES.followRequested,
} as const;
