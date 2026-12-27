import { afterEach, describe, expect, it, vi } from 'vitest';

const loadRobots = async () => {
  vi.resetModules();
  return (await import('./robots')).default();
};

describe('랜딩 robots', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('운영 배포는 수집을 열고 sitemap 주소를 알린다', async () => {
    vi.stubEnv('SITE_INDEXING', 'enabled');

    expect(await loadRobots()).toEqual({
      rules: { userAgent: '*', allow: '/' },
      sitemap: 'https://bunch.kr/sitemap.xml',
    });
  });

  it('미리보기·로컬 빌드는 전부 막는다', async () => {
    vi.stubEnv('SITE_INDEXING', '');

    expect(await loadRobots()).toEqual({ rules: { userAgent: '*', disallow: '/' } });
  });
});
