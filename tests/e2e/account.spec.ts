import { randomUUID } from 'node:crypto';
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { daysFromToday } from '../../src/lib/booking/format';

async function mailLink(request: APIRequestContext, address: string, subject: string) {
  let link: string | undefined;
  await expect.poll(async () => {
    const inbox = await request.get('http://127.0.0.1:54324/api/v1/messages');
    if (!inbox.ok()) return '';
    const summary = await inbox.json() as { messages: { ID: string; Subject: string; To: { Address: string }[] }[] };
    const message = summary.messages?.find(item => item.Subject.includes(subject) && item.To.some(recipient => recipient.Address === address));
    if (!message) return '';
    const response = await request.get('http://127.0.0.1:54324/api/v1/message/' + message.ID);
    if (!response.ok()) return '';
    const mail = await response.json() as { HTML: string };
    link = mail.HTML.match(/href="([^"]+)"/)?.[1]?.replaceAll('&amp;', '&');
    return link ?? '';
  }, { timeout: 15_000 }).toMatch(/localhost:3000\/auth\/callback/);
  return link!;
}

async function login(page: Page, email: string, password: string) {
  await page.getByLabel('이메일', { exact: true }).fill(email);
  await page.getByLabel('비밀번호', { exact: true }).fill(password);
  await page.getByRole('button', { name: '로그인', exact: true }).click();
}

test('이메일 인증, 세션 유지, 예약, 재설정, 회원 탈퇴와 관리자 접근 제한', async ({ page, request }) => {
  const email = 'qa-' + randomUUID() + '@courtly.test';
  const oldPassword = 'Courtly-Local-' + randomUUID();
  const newPassword = 'Courtly-Changed-' + randomUUID();
  await page.goto('/login?mode=signup');
  await page.getByLabel('이름', { exact: true }).fill('로컬 검증 회원');
  await page.getByLabel('이메일', { exact: true }).fill(email);
  await page.getByLabel('비밀번호', { exact: true }).fill(oldPassword);
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: '회원가입', exact: true }).click();
  await expect(page.locator('main [role="status"]')).toContainText('메일을 확인');
  await page.goto(await mailLink(request, email, '이메일 인증'));
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('내 예약');
  await page.reload();
  await expect(page.getByText(email)).toBeVisible();
  await page.goto('/admin');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('운영자 권한이 필요합니다');

  await page.goto('/book?day=' + daysFromToday(2)[1].key);
  await page.locator('.slot:enabled').first().click();
  await page.getByRole('button', { name: '예약 계속하기' }).click();
  await expect(page).toHaveURL(/\/checkout\/[0-9a-f-]+/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('예약 결제');
  await page.getByRole('link', { name: '내 예약으로 이동' }).click();
  await expect(page.getByText(/결제 대기/).first()).toBeVisible();
  await page.getByRole('button', { name: '예약 포기' }).click();
  await expect(page.getByText(/예약 취소/).first()).toBeVisible();
  await page.getByRole('button', { name: '로그아웃' }).click();
  await expect(page).toHaveURL('/');

  await page.goto('/login?mode=reset');
  await page.getByLabel('이메일', { exact: true }).fill(email);
  await page.getByRole('button', { name: '재설정 메일 요청' }).click();
  await page.goto(await mailLink(request, email, '비밀번호 재설정'));
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('새 비밀번호');
  await page.getByLabel('새 비밀번호').fill(newPassword);
  await page.getByRole('button', { name: '비밀번호 변경' }).click();
  await expect(page.locator('main [role="status"]')).toContainText('새 비밀번호로 로그인');
  await login(page, email, newPassword);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('내 예약');
  await page.getByText('회원 탈퇴', { exact: true }).click();
  await page.getByLabel('탈퇴 확인').fill('회원 탈퇴');
  await page.getByRole('button', { name: '계정 삭제' }).click();
  await expect(page.locator('main [role="status"]')).toContainText('탈퇴를 완료');
  await login(page, email, newPassword);
  await expect(page.locator('main [role="status"]')).toContainText('이메일 또는 비밀번호');
});
