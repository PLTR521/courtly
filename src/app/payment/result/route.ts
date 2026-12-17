import { NextResponse, type NextRequest } from 'next/server';
import { siteUrl } from '@/lib/auth/config';
import { currentUser, serviceClient } from '@/lib/auth/server';
import { idPattern } from '@/lib/booking/format';
import { approvePayment } from '@/lib/payments/orders';

export async function GET(request: NextRequest) {
  const user = await currentUser();
  const query = request.nextUrl.searchParams;
  const order = query.get('orderId') ?? (query.has('code') ? query.get('checkout') ?? '' : '');
  const key = query.get('paymentKey') ?? '';
  const amount = Number(query.get('amount'));
  let notice = 'payment_invalid';
  if (user && idPattern.test(order)) {
    if (query.has('code') && !key) {
      const { data } = await serviceClient().rpc('release_pending', { p_user: user.id, p_order: order });
      notice = data ? 'payment_failed' : 'payment_recorded';
    } else if (key.length > 0 && key.length <= 200 && Number.isSafeInteger(amount) && amount > 0) {
      notice = await approvePayment(user.id, order, key, amount);
    }
  }
  const response = NextResponse.redirect(new URL(`${user ? '/account' : '/login'}?notice=${notice}`, siteUrl()));
  response.headers.set('Cache-Control', 'no-store');
  response.headers.set('Referrer-Policy', 'no-referrer');
  return response;
}
