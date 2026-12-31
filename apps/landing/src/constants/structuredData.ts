import { CONTACT_EMAIL, INSTAGRAM_URL } from './footerLinks';
import { APP_STORE_URL } from './headerLinks';
import { SITE_DESCRIPTION, SITE_NAME, SITE_NAME_FULL, SITE_NAME_KO, SITE_ORIGIN } from './site';

const ORGANIZATION_ID = `${SITE_ORIGIN}/#organization`;
const NAMES = { name: SITE_NAME_FULL, alternateName: [SITE_NAME_KO, SITE_NAME] };

/** 검색 엔진이 사이트·운영 주체·앱을 한 서비스로 읽는 구조화 데이터(schema.org). 평점처럼 확인되지 않은 값은 넣지 않음 */
export const STRUCTURED_DATA = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'Organization',
      '@id': ORGANIZATION_ID,
      ...NAMES,
      url: `${SITE_ORIGIN}/`,
      logo: `${SITE_ORIGIN}/icons/icon-192.png`,
      email: CONTACT_EMAIL,
      sameAs: [INSTAGRAM_URL, APP_STORE_URL],
    },
    {
      '@type': 'WebSite',
      '@id': `${SITE_ORIGIN}/#website`,
      ...NAMES,
      url: `${SITE_ORIGIN}/`,
      inLanguage: 'ko-KR',
      publisher: { '@id': ORGANIZATION_ID },
    },
    {
      '@type': 'MobileApplication',
      '@id': `${SITE_ORIGIN}/#app`,
      ...NAMES,
      description: SITE_DESCRIPTION,
      operatingSystem: 'iOS',
      applicationCategory: 'SocialNetworkingApplication',
      installUrl: APP_STORE_URL,
      offers: { '@type': 'Offer', price: 0, priceCurrency: 'KRW' },
      publisher: { '@id': ORGANIZATION_ID },
    },
  ],
};
