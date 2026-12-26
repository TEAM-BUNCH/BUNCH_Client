// 랜딩 주소와 공유 정보. 서비스 이름·슬로건·공유 이미지는 web(`apps/web/src/shared/constants/site.ts`)과 같은 값

/** 랜딩 운영 주소(루트 도메인). 서비스 앱은 app.bunch.kr, 어드민은 admin.bunch.kr */
export const SITE_ORIGIN = 'https://bunch.kr';

/** 서비스 이름(앱스토어·웹 모두 대문자, 로고 그림만 소문자 bunch) */
export const SITE_NAME = 'BUNCH';

/** 서비스 슬로건. 검색 결과·공유 미리보기에 씀 */
export const SITE_SLOGAN = '함께한 순간이 모이는 곳';

/** 공용 공유 이미지(web의 public/images/og/default.png와 같은 파일, Figma 「오픈그래프 이미지」 슬로건판 1.5배) */
export const SITE_OG_IMAGE = {
  url: '/images/og/default.png',
  width: 1800,
  height: 945,
  alt: `${SITE_NAME} ${SITE_SLOGAN}`,
};

/** 운영 배포만 검색에 노출. 미리보기(bunch-landing-dev.vercel.app)·로컬 빌드는 막음(landing-deploy.yml이 켬) */
export const IS_INDEXABLE = process.env.SITE_INDEXING === 'enabled';
