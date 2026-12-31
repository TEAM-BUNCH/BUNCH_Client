import { expect, test, type Page } from '@playwright/test';

const startAs = (page: Page, session: string) =>
  page.addInitScript((value) => localStorage.setItem('bunch:mock-session', value), session);
const notice = (page: Page) => page.getByRole('alertdialog', { name: '번치 이용이 제한되었어요' });
const searchTitle = (page: Page) => page.getByRole('heading', { level: 1, name: '번치 검색' });

test('피드 헤더에서 번치 검색으로 들어가고, 돌아오면 피드 스크롤이 그대로다', async ({ page }) => {
  await page.goto('/feed');
  const feed = page.getByRole('main').filter({ has: page.getByRole('article') });
  await expect(page.getByRole('article').first()).toBeVisible();
  await feed.evaluate((main) => main.scrollTo({ top: 900 }));
  // 스크롤 위치는 멈춘 뒤 100ms에 history 항목에 저장됨
  const historyState = () => page.evaluate(() => JSON.stringify(window.history.state));
  await expect.poll(historyState).toContain('"pageScroll":900');
  // 내리면 헤더가 숨으므로 조금 올려 다시 보이게
  await feed.evaluate((main) => main.scrollTo({ top: 700 }));
  const scrollTop = () => feed.evaluate((main) => Math.round(main.scrollTop));
  await expect.poll(scrollTop).toBe(700);
  await expect.poll(historyState).toContain('"pageScroll":700');

  await page.getByRole('link', { name: '번치 검색' }).click();
  await expect(page).toHaveURL(/\/bunches\/search$/);
  await expect(page.getByRole('article')).toHaveCount(0);
  await expect(page.getByRole('searchbox', { name: '번치 이름 검색' })).not.toBeFocused();
  await page.getByRole('searchbox', { name: '번치 이름 검색' }).fill('캠핑');
  await expect(page).toHaveURL(/\?q=/);
  await expect(page.getByText('검색 결과 1개')).toHaveCount(1);

  await page.getByRole('button', { name: '뒤로 가기' }).click();
  await expect(page).toHaveURL(/\/feed$/);
  await expect(searchTitle(page)).toHaveCount(0);
  await expect.poll(scrollTop).toBe(700);
});

test('검색 중 지금 번치가 이용 제한이면 연결 오류 대신 안내하고 이용할 수 있는 번치로 간다', async ({
  page,
}) => {
  await startAs(page, 'suspended-bunch');
  await page.goto('/bunches/search?q=캠핑');
  await expect(notice(page)).toBeVisible();
  await expect(page.getByText('연결이 끊겼어요. 다시 시도해주세요.')).toHaveCount(0);
  await notice(page).getByRole('button', { name: '확인' }).click();

  await expect(page).toHaveURL(/\/bunch$/);
  await expect(page.getByRole('heading', { level: 1, name: '퇴근런클럽' })).toBeVisible();
  await expect(page.getByText('퇴근런클럽 번치로 전환했어요.')).toBeVisible();
});

test('소속 번치가 모두 이용 제한이면 번치 탭의 이용할 수 있는 번치 없음 화면으로 간다', async ({
  page,
}) => {
  await startAs(page, 'all-bunches-suspended');
  await page.goto('/bunches/search?q=캠핑');
  await notice(page).getByRole('button', { name: '확인' }).click();

  await expect(page).toHaveURL(/\/bunch$/);
  await expect(
    page.getByRole('heading', { level: 1, name: '이용할 수 있는 번치가 없어요' }),
  ).toBeVisible();
  await expect(page.getByRole('navigation', { name: '주요 메뉴' })).toBeVisible();
  await expect(notice(page)).toBeHidden();
});
