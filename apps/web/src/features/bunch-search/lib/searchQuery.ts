// 번치 검색어 규칙(기능명세서 6.4.4). 서버는 앞뒤 공백을 빼고 NFC로 맞춘 뒤 코드포인트 1~12자가 아니면 거절함
// 입력 `maxLength`는 UTF-16 단위라 이모지를 2자로 세어 쓰지 않고 여기서 코드포인트로 셈
export const SEARCH_QUERY_MAX_LENGTH = 12;

const codePoints = (value: string) => Array.from(value);

/** 서버가 검색하는 모양(앞뒤 공백 제거·NFC). 공백뿐이면 빈 글자 */
export const normalizeSearchQuery = (value: string) => value.trim().normalize('NFC');

/**
 * 입력값을 12자 안으로 자름. 앞 공백은 서버가 세지 않아 두고, 그 뒤를 NFC 코드포인트 12자까지 남김
 * 한글 조합 중에는 부르지 않음(조합 중인 글자를 자르면 입력이 깨짐)
 */
export const clampSearchInput = (value: string) => {
  const nfc = value.normalize('NFC');
  const lead = /^\s*/.exec(nfc)?.[0] ?? '';
  const rest = codePoints(nfc.slice(lead.length));
  if (rest.length <= SEARCH_QUERY_MAX_LENGTH) return value;
  return lead + rest.slice(0, SEARCH_QUERY_MAX_LENGTH).join('');
};
