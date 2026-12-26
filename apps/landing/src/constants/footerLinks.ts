export const CONTACT_EMAIL = 'wearebunch@gmail.com';

/** 메일 앱 작성 화면. 받는 사람 칸이 채워진 채로 열림 */
export const MAIL_URL = `mailto:${CONTACT_EMAIL}`;

/** 마우스로 보는 PC는 메일 앱이 없을 수 있어 Gmail 웹 작성 화면으로 엶 */
export const GMAIL_COMPOSE_URL = `https://mail.google.com/mail/?view=cm&fs=1&to=${CONTACT_EMAIL}`;

export const INSTAGRAM_URL = 'https://www.instagram.com/bunchteam';

export const FOOTER_LINKS = [
  {
    label: '개인정보처리방침',
    href: 'https://slow-partner-879.notion.site/41c2a6eead62801c85edf007ffb9532b',
  },
  {
    label: '서비스이용약관',
    href: 'https://slow-partner-879.notion.site/41c2a6eead6280f88c33c3645ee5b79c',
  },
  { label: '문의하기', href: 'https://pf.kakao.com/_QpxnxeX' },
] as const;
