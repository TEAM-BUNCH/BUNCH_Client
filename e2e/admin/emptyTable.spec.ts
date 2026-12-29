import { expect, ok, test } from './adminApi';

const EMPTY_PAGE = { items: [], totalCount: 0, page: 1, size: 10 };
const SCREENS = [
  {
    path: '/reports',
    api: '/api/v1/admin/reports',
    counts: { statusCounts: {} },
    table: '신고 목록',
  },
  {
    path: '/members',
    api: '/api/v1/admin/members',
    counts: { tabCounts: { members: 0, bunches: 0 } },
    table: '정지 회원 목록',
  },
  {
    path: '/spots',
    api: '/api/v1/admin/spots',
    counts: { tabCounts: { all: 0, live: 0, scheduled: 0, draft: 0, ended: 0 } },
    table: '번치 스팟 목록',
  },
];

for (const { path, api, counts, table: name } of SCREENS) {
  test(`창이 좁아도 ${name}의 0건 안내는 표 가운데에 있다`, async ({ page, adminApi }) => {
    adminApi.on('GET', api, () => ok({ ...EMPTY_PAGE, ...counts }));
    // 세 표 모두 열 최소 폭의 합보다 좁아지는 창
    await page.setViewportSize({ width: 1091, height: 765 });
    await page.goto(path);

    const table = page.getByRole('table', { name });
    const cell = table.getByRole('cell').filter({ hasText: '없어요' });
    await expect(cell).toBeVisible();

    const tableBox = await table.boundingBox();
    const cellBox = await cell.boundingBox();
    if (!tableBox || !cellBox) throw new Error('표나 안내 칸이 보이지 않음');
    const left = cellBox.x - tableBox.x;
    const right = tableBox.x + tableBox.width - (cellBox.x + cellBox.width);
    expect(Math.abs(left - right)).toBeLessThanOrEqual(1);
  });
}
