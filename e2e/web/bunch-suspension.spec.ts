import { expect, test, type Page } from '@playwright/test';

const startAs = (page: Page, session: string) =>
  page.addInitScript((value) => localStorage.setItem('bunch:mock-session', value), session);
const notice = (page: Page) => page.getByRole('alertdialog', { name: '번치 이용이 제한되었어요' });
const noAvailable = (page: Page) =>
  page.getByRole('heading', { level: 1, name: '이용할 수 있는 번치가 없어요' });
const openTab = (page: Page, name: string) =>
  page.getByRole('navigation', { name: '주요 메뉴' }).getByRole('link', { name }).click();

test('지금 번치가 이용 제한되면 피드에서 안내하고, 확인하면 다른 번치의 번치 탭으로 간다', async ({
  page,
}) => {
  await startAs(page, 'suspended-bunch');
  await page.goto('/feed');
  await notice(page).getByRole('button', { name: '확인' }).click();

  await expect(page).toHaveURL(/\/bunch$/);
  await expect(page.getByRole('heading', { level: 1, name: '퇴근런클럽' })).toBeVisible();
  await expect(page.getByText('퇴근런클럽 번치로 전환했어요.')).toBeVisible();
  await expect(notice(page)).toBeHidden();
});

test('소속 번치가 모두 이용 제한이면 한 번만 안내하고 세 탭이 이용할 수 있는 번치 없음 화면이다', async ({
  page,
}) => {
  await startAs(page, 'all-bunches-suspended');
  await page.goto('/bunch');
  await notice(page).getByRole('button', { name: '확인' }).click();
  await expect(noAvailable(page)).toBeFocused();

  for (const [tab, path] of [
    ['피드', '/feed'],
    ['사진함', '/photos'],
  ] as const) {
    await openTab(page, tab);
    await page.waitForURL(`**${path}`);
    // 전환이 끝나 이전 탭 화면이 빠질 때까지
    await expect(noAvailable(page)).toHaveCount(1);
    await expect(noAvailable(page)).toBeVisible();
    await expect(notice(page)).toBeHidden();
  }
  await page.getByRole('button', { name: '새 번치 만들기' }).click();
  await expect(page).toHaveURL(/\/onboarding\/create$/);
});

test('이용 제한 안내에서 번치를 나가면 남은 번치가 모두 제한일 때 이용할 수 있는 번치 없음 화면의 제목으로 간다', async ({
  page,
}) => {
  await startAs(page, 'all-bunches-suspended');
  await page.goto('/bunch');
  await notice(page).getByRole('button', { name: '번치 나가기' }).click();
  const leave = page.getByRole('alertdialog', { name: '여행쥬아 번치를 나갈까요?' });
  await leave.getByRole('button', { name: '취소' }).click();
  await notice(page).getByRole('button', { name: '번치 나가기' }).click();
  await leave.getByRole('button', { name: '나가기' }).click();

  await expect(page.getByText('여행쥬아 번치를 나왔어요.')).toBeVisible();
  await expect(noAvailable(page)).toBeFocused();
});
