import { expect, test } from '@playwright/test';

// 좋아요·댓글이 0인 캠핑러버 번들(가짜 DB 시작 데이터)
const BUNDLE = '캠핑러버의 번들 여름밤 바닷가 캠핑';

test('피드 번들 상세에서 좋아요·댓글을 남기고 돌아오면 카드에 반영된다', async ({ page }) => {
  await page.goto('/feed');
  const card = page.getByRole('article', { name: BUNDLE });
  await expect(card.getByRole('button', { name: '좋아요 0' })).toBeVisible();

  await card.getByRole('button', { name: /사진 열기$/ }).click();
  await expect(page).toHaveURL(/\/bunches\/\d+\/bundles\/\d+/);
  // 전환 동안 남아 있는 피드 화면의 같은 이름 버튼과 겹치지 않게 피드가 빠진 뒤 진행
  await expect(card).toBeHidden();

  await page.getByRole('button', { name: '좋아요 0' }).click();
  await expect(page.getByRole('button', { name: '좋아요 1' })).toBeVisible();

  await page.getByRole('textbox', { name: '여행쥬아로 댓글 달기' }).fill('다음엔 같이 가요');
  await page.getByRole('button', { name: '보내기' }).click();
  await expect(
    page.getByRole('region', { name: '댓글' }).getByText('다음엔 같이 가요'),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: '댓글 1' })).toBeVisible();

  await page.goBack();
  await expect(page).toHaveURL(/\/feed$/);
  await expect(card.getByRole('button', { name: '좋아요 1' })).toBeVisible();
  await expect(card.getByRole('button', { name: '댓글 1' })).toBeVisible();
});

test('번치 스팟을 상세에서 숨기면 보던 위치의 카드 자리에 안내가 잠깐 보였다가 사라진다', async ({
  page,
}) => {
  await page.goto('/feed');
  const spot = page.getByRole('article', { name: '광고 플로디스튜디오', exact: true });
  await spot.scrollIntoViewIfNeeded();
  await expect(spot.getByRole('button', { name: /더보기/ })).toHaveCount(0);
  const top = async (target: typeof spot) => Math.round((await target.boundingBox())?.y ?? NaN);
  const openedAt = await top(spot);

  await spot.getByRole('button', { name: '플로디스튜디오 자세히 보기' }).click();
  await expect(page).toHaveURL(/\/bunch-spots\/\d+$/);
  await expect(spot).toBeHidden();

  const sheet = page.getByRole('dialog', { name: /^이 장소를 숨길까요/ });
  await page.getByRole('button', { name: '장소 더보기' }).click();
  await sheet.getByRole('button', { name: '취소' }).click();
  await expect(sheet).toBeHidden();
  await expect(page).toHaveURL(/\/bunch-spots\/\d+$/);

  await page.getByRole('button', { name: '장소 더보기' }).click();
  await sheet.getByRole('button', { name: '숨기기' }).hover();
  const box = (await sheet.boundingBox())!;
  const x = box.x + box.width / 2;
  await page.mouse.move(x, box.y + 10);
  await page.mouse.down();
  await page.mouse.move(x, box.y + 300, { steps: 12 });
  await page.mouse.up();
  await expect(sheet).toBeHidden();
  await expect(page).toHaveURL(/\/bunch-spots\/\d+$/);

  await page.getByRole('button', { name: '장소 더보기' }).click();
  await sheet.getByRole('button', { name: '숨기기' }).click();

  await expect(page).toHaveURL(/\/feed$/);
  const notice = page.getByRole('article', { name: /^광고 플로디스튜디오, 장소를 숨김 처리/ });
  await expect(notice).toBeFocused();
  expect(Math.abs((await top(notice)) - openedAt)).toBeLessThanOrEqual(2);
  await expect(notice).toBeHidden();
  await expect(spot).toHaveCount(0);
});

test('같은 번치 스팟이 위쪽에도 있으면 숨긴 뒤 누른 자리에만 안내가 같은 위치로 보인다', async ({
  page,
}) => {
  // 가짜 서버는 스팟이 한 자리뿐이라, 피드 응답의 맨 앞에 같은 스팟을 하나 더 넣음(숨긴 뒤에는 응답에 없어 넣지 않음)
  await page.addInitScript(() => {
    const original = window.fetch;
    window.fetch = async (...args) => {
      const response = await original(...args);
      if (new URL(response.url || location.href).pathname !== '/api/feed') return response;
      const body = (await response.json()) as { data: { items: { type: string }[] } };
      const { items } = body.data;
      const spot = items.find((item) => item.type === 'ADVERTISEMENT');
      if (spot) items.unshift(spot);
      return new Response(JSON.stringify(body), {
        status: response.status,
        headers: response.headers,
      });
    };
  });
  await page.goto('/feed');
  const spots = page.getByRole('article', { name: '광고 플로디스튜디오', exact: true });
  await expect(spots).toHaveCount(2);
  const spot = spots.last();
  await spot.scrollIntoViewIfNeeded();
  const openedAt = (await spot.boundingBox())!.y;
  await spot.getByRole('button', { name: '플로디스튜디오 자세히 보기' }).click();
  await expect(page).toHaveURL(/\/bunch-spots\/\d+$/);
  await expect(spots).toHaveCount(0);

  await page.getByRole('button', { name: '장소 더보기' }).click();
  await page
    .getByRole('dialog', { name: /^이 장소를 숨길까요/ })
    .getByRole('button', { name: '숨기기' })
    .click();

  const notice = page.getByRole('article', { name: /^광고 플로디스튜디오, 장소를 숨김 처리/ });
  await expect(notice).toBeFocused();
  await expect(notice).toHaveCount(1);
  await expect(spots).toHaveCount(0);
  expect(Math.abs((await notice.boundingBox())!.y - openedAt)).toBeLessThanOrEqual(2);
});
