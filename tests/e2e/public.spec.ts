import { expect, test } from '@playwright/test';
import { daysFromToday } from '../../src/lib/booking/format';

test('시설 홈과 예약 화면에 진입하고 날짜가 새로고침 후 유지된다', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('오늘, 코트에서');
  await expect(page.getByRole('img', { name: /테라코타색/ })).toBeVisible();
  await page.getByRole('link', { name: '코트 예약하기' }).click();
  await expect(page.getByRole('heading', { name: '코트 예약', level: 1 })).toBeVisible();
  const tomorrow = daysFromToday(2)[1].key;
  const date = page.getByLabel('예약 날짜 직접 선택');
  await date.fill(tomorrow);
  await expect(page).toHaveURL(new RegExp(tomorrow));
  await expect(page.locator('.slot:enabled').first()).toBeVisible();
  await page.locator('.slot:enabled').first().click();
  await expect(page.getByRole('button', { name: '예약 계속하기' })).toBeEnabled();
  await page.reload();
  await expect(date).toHaveValue(tomorrow);
  await expect(page.getByRole('button', { name: '예약 계속하기' })).toBeEnabled();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
});

test('실시간 시간표 요청 오류가 표시되고 재시도할 수 있다', async ({ page }) => {
  const tomorrow = daysFromToday(2)[1].key;
  await page.route('**/api/availability?*', route => route.abort());
  await page.goto('/book?day=' + tomorrow);
  await expect(page.getByRole('button', { name: '다시 확인' })).toBeVisible();
  await expect(page.getByRole('button', { name: '예약 계속하기' })).toBeDisabled();
  await page.unroute('**/api/availability?*');
  await page.getByRole('button', { name: '다시 확인' }).click();
  await expect(page.locator('.slot:enabled').first()).toBeVisible();
});

test('공개 관리자 체험의 변경은 다른 브라우저 세션에 나타나지 않는다', async ({ page, browser }) => {
  await page.goto('/admin/demo');
  await page.getByRole('button', { name: '09:00 코트 대관 취소' }).click();
  await expect(page.getByText('취소 · 전액 환불')).toBeVisible();
  await page.reload();
  await expect(page.getByText('취소 · 전액 환불')).toBeVisible();
  const other = await browser.newContext();
  try {
    const second = await other.newPage();
    await second.goto('http://localhost:3000/admin/demo');
    await expect(second.getByRole('button', { name: '09:00 코트 대관 취소' })).toBeVisible();
  } finally {
    await other.close();
  }
});

test('PWA가 오프라인 탐색에서 연결 안내 페이지를 연다', async ({ page, context }, testInfo) => {
  test.skip(testInfo.project.name !== 'chromium', '데스크톱 Chromium에서 서비스 워커를 검증합니다.');
  await page.goto('/');
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  await context.setOffline(true);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('인터넷 연결을 확인해 주세요.');
});
