import type { MetadataRoute } from 'next';
import { SITE_ORIGIN } from '@/constants/site';

// 공개 화면은 첫 페이지 하나
export default function sitemap(): MetadataRoute.Sitemap {
  return [{ url: `${SITE_ORIGIN}/` }];
}
