import { devices, expect, type Page, test } from '@playwright/test';

// 랜딩은 가볍게: 끝까지 스크롤해도 실행 오류·CSP 위반이 없는지와 밖으로 나가는 링크만 확인.
// 장면 모양·타이밍은 단위 테스트와 실기기 확인 몫(docs/workflows/e2e-testing.md)
const APP_STORE_URL = 'https://apps.apple.com/kr/app/%EB%B2%88%EC%B9%98-bunch/id6834488511';
const MAIL_URL = 'mailto:wearebunch@gmail.com';
const INSTAGRAM_URL = 'https://www.instagram.com/bunchteam';

// describe 안에서는 브라우저 종류를 바꿀 수 없어 기기 설정에서 뺌
const { defaultBrowserType: _mobileBrowser, ...pixel7 } = devices['Pixel 7'];

const VIEWPORTS = [
  { name: 'PC', use: { viewport: { width: 1440, height: 900 } } },
  { name: '모바일', use: pixel7 },
];

/** 콘솔 오류·실행 오류·CSP 위반을 모음 */
const collectErrors = async (page: Page) => {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (event) => {
      console.error(`CSP 위반: ${event.violatedDirective} ${event.blockedURI}`);
    });
  });
  return errors;
};

/** 한 화면씩 내려 장면마다 그려지게 하고 맨 아래에서 멈춤 */
const scrollToEnd = async (page: Page) => {
  await page.evaluate(async () => {
    const nextFrame = () =>
      new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    for (let y = 0; y < document.documentElement.scrollHeight; y += window.innerHeight * 0.8) {
      window.scrollTo(0, y);
      await nextFrame();
    }
    window.scrollTo(0, document.documentElement.scrollHeight);
    await nextFrame();
  });
};

for (const { name, use } of VIEWPORTS) {
  test.describe(name, () => {
    test.use(use);

    test('끝까지 스크롤해도 오류가 없고 앱 설치·메일·인스타그램 링크가 맞다', async ({ page }) => {
      const errors = await collectErrors(page);
      await page.goto('/');

      const header = page.getByRole('banner');
      await expect(header.getByRole('link', { name: 'App Store에서 받기' })).toHaveAttribute(
        'href',
        APP_STORE_URL,
      );

      await scrollToEnd(page);

      // 푸터가 main 안의 마지막 장면에 있어 contentinfo 역할이 없음
      const footer = page.locator('footer');
      const mail = footer.getByRole('link', { name: /이메일/ });
      await expect(mail).toBeVisible();
      await expect(mail).toHaveAttribute('href', MAIL_URL);
      const instagram = footer.getByRole('link', { name: /인스타그램/ });
      await expect(instagram).toHaveAttribute('href', INSTAGRAM_URL);
      await expect(instagram).toHaveAttribute('target', '_blank');

      // 헤더와 10 장면 버튼 두 곳
      const appStoreLinks = page.getByRole('link', { name: 'App Store에서 받기' });
      await expect(appStoreLinks).toHaveCount(2);
      for (const link of await appStoreLinks.all()) {
        await expect(link).toHaveAttribute('href', APP_STORE_URL);
      }

      expect(errors).toEqual([]);
    });
  });
}
