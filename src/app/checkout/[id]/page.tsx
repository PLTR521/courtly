import Link from 'next/link';
import { notFound } from 'next/navigation';
import { CheckoutButton } from '@/components/checkout-button';
import { requireUser, sessionClient } from '@/lib/auth/server';
import { siteUrl } from '@/lib/auth/config';
import { idPattern, seoulDate, seoulTime, won } from '@/lib/booking/format';
import { tossTestConfig } from '@/lib/payments/toss';
import { requestTime } from '@/lib/request-time';

export const metadata = { title: '예약 결제' };
export default async function Checkout({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!idPattern.test(id)) notFound();
  const user = await requireUser('/checkout/' + id);
  const client = (await sessionClient())!;
  const { data } = await client.from('bookings').select('id,label,starts_at,ends_at,expires_at,total,state,payments(state)').eq('id', id).eq('user_id', user.id).maybeSingle();
  if (!data) notFound();
  const payment = Array.isArray(data.payments) ? data.payments[0] : data.payments;
  const eligible = data.state === 'held' && payment?.state === 'pending' && new Date(data.expires_at).getTime() > requestTime();
  const testConfig = tossTestConfig();
  const resultUrl = new URL('/payment/result', siteUrl()).toString();
  return <main id="main" className="shell page entry-page"><section className="entry-card">
    <p className="eyebrow">테스트 결제</p><h1>예약 결제</h1>
    <dl><div><dt>예약</dt><dd>{data.label}</dd></div><div><dt>일시</dt><dd>{seoulDate(data.starts_at)} {seoulTime(data.starts_at)}–{seoulTime(data.ends_at)}</dd></div>
      <div><dt>결제 가능 시간</dt><dd>{seoulTime(data.expires_at)}까지</dd></div></dl>
    <div className="order-total"><span>결제 금액</span><strong>{won(data.total)}</strong></div>
    {eligible && testConfig ? <CheckoutButton clientKey={testConfig.clientKey} customerKey={user.id} order={data.id} name={data.label} amount={data.total} resultUrl={resultUrl} expiresAt={data.expires_at} />
      : <p role="status" className="notice">{eligible ? '토스페이먼츠 테스트 키 설정 후 결제할 수 있습니다.' : '이미 처리되었거나 결제 가능 시간이 지났습니다.'}</p>}
    <p className="smallprint">테스트 결제입니다. 실제 금액은 청구되지 않습니다.</p>
    <Link className="inline-link" href="/account">내 예약으로 이동</Link>
  </section></main>;
}
