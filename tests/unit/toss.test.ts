import { afterEach, describe, expect, it, vi } from 'vitest';
import { toss, tossTestConfig } from '@/lib/payments/toss';

vi.mock('server-only', () => ({}));
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('토스 어댑터 요청 계약 (네트워크 모의)', () => {
  it('라이브 키 환경에서 요청을 차단한다', async () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    vi.stubEnv('NEXT_PUBLIC_TOSS_CLIENT_KEY', 'live_ck_fixture');
    vi.stubEnv('TOSS_SECRET_KEY', 'live_sk_fixture');
    expect(tossTestConfig()).toBeNull();
    await expect(toss.confirm('order-demo', 'key', 32000)).rejects.toThrow('TEST_GATEWAY_NOT_CONFIGURED');
    expect(fetch).not.toHaveBeenCalled();
  });
  it('승인과 부분 취소에 각각 고정된 멱등키와 서버 금액을 제출한다', async () => {
    vi.stubEnv('NEXT_PUBLIC_TOSS_CLIENT_KEY', 'test_ck_fixture');
    vi.stubEnv('TOSS_SECRET_KEY', 'test_sk_fixture');
    const fetch = vi.fn<(url: string, options: RequestInit) => Promise<Response>>()
      .mockImplementation(async () => Response.json({ status: 'DONE' }));
    vi.stubGlobal('fetch', fetch);
    await toss.confirm('order-demo', 'test-transaction', 32000);
    await toss.confirm('order-demo', 'test-transaction', 32000);
    await toss.cancel('order-demo', 'test-transaction', 16000);
    const [first, second, cancellation] = fetch.mock.calls;
    expect(first[0]).toBe('https://api.tosspayments.com/v1/payments/confirm');
    expect(first[1].body).toBe(JSON.stringify({ orderId: 'order-demo', paymentKey: 'test-transaction', amount: 32000 }));
    expect(new Headers(first[1].headers).get('Idempotency-Key')).toBe(new Headers(second[1].headers).get('Idempotency-Key'));
    expect(cancellation[0]).toBe('https://api.tosspayments.com/v1/payments/test-transaction/cancel');
    expect(new Headers(cancellation[1].headers).get('Idempotency-Key')).toBe('courtly-cancel-order-demo');
    expect(JSON.parse(cancellation[1].body as string).cancelAmount).toBe(16000);
  });
});
