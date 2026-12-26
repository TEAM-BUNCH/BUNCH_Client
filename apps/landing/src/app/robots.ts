import type { MetadataRoute } from 'next';
import { IS_INDEXABLE, SITE_ORIGIN } from '@/constants/site';

// 운영 배포만 수집을 열고, 미리보기·로컬 빌드는 전부 막음(root layout의 noindex와 같은 조건)
export default function robots(): MetadataRoute.Robots {
  if (!IS_INDEXABLE) return { rules: { userAgent: '*', disallow: '/' } };
  return { rules: { userAgent: '*', allow: '/' }, sitemap: `${SITE_ORIGIN}/sitemap.xml` };
}
