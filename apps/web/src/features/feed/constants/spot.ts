/**
 * BUNCH SPOT 상세 이동을 켤지(#896). 운영 서버의 상세 조회(명세 024) 연결 확인 전이라 끔
 * 꺼 두면 카드를 누를 때 이전처럼 외부 링크를 열고, 상세 주소는 없는 페이지로 처리(카드 콕하기는 그대로)
 * 백엔드 준비 후 true로 다시 켬(docs/specs/feed.md 확인 항목)
 */
export const BUNCH_SPOT_DETAIL_ENABLED = false;
