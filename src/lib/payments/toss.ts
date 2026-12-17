import 'server-only';

export type TossCancellation = { transactionKey: string; cancelAmount: number; cancelStatus: string; cancelReason: string };
export type TossPayment = {
  orderId: string; paymentKey: string; status: string; totalAmount: number; balanceAmount: number;
  lastTransactionKey: string | null; cancels: TossCancellation[] | null;
};

export class TossError extends Error {
  constructor(readonly code: string, readonly status: number) { super(code); }
}

export function tossTestConfig() {
  const clientKey = process.env.NEXT_PUBLIC_TOSS_CLIENT_KEY;
  const secret = process.env.TOSS_SECRET_KEY;
  return clientKey?.startsWith('test_ck_') && secret?.startsWith('test_sk_') ? { clientKey, secret } : null;
}

async function request(path: string, payload?: object, idempotencyKey?: string): Promise<TossPayment> {
  const config = tossTestConfig();
  if (!config) throw new TossError('TEST_GATEWAY_NOT_CONFIGURED', 503);
  const headers: Record<string, string> = {
    Authorization: `Basic ${Buffer.from(`${config.secret}:`).toString('base64')}`,
    'Content-Type': 'application/json',
  };
  if (idempotencyKey) headers['Idempotency-Key'] = idempotencyKey;
  const response = await fetch(`https://api.tosspayments.com/v1/payments${path}`, {
    method: payload ? 'POST' : 'GET', headers, body: payload ? JSON.stringify(payload) : undefined,
    cache: 'no-store', signal: AbortSignal.timeout(9000),
  });
  const data = await response.json();
  if (!response.ok) throw new TossError(String(data.code ?? 'PROVIDER_HTTP_ERROR'), response.status);
  return data as TossPayment;
}

export const toss = {
  confirm: (order: string, key: string, amount: number) => request('/confirm', { orderId: order, paymentKey: key, amount }, `courtly-confirm-${order}`),
  lookup: (key: string) => request(`/${encodeURIComponent(key)}`),
  cancel: (order: string, key: string, amount: number) => request(`/${encodeURIComponent(key)}/cancel`, {
    cancelReason: `COURTLY ${order}`, cancelAmount: amount,
  }, `courtly-cancel-${order}`),
};
