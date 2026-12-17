import { timingSafeEqual } from 'node:crypto';
import { type NextRequest, NextResponse } from 'next/server';
import { serviceClient } from '@/lib/auth/server';
import { processRefund, recoverApproval } from '@/lib/payments/orders';
import { tossTestConfig } from '@/lib/payments/toss';

export const maxDuration = 60;

export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const supplied = Buffer.from(request.headers.get('authorization') ?? '');
  const expected = Buffer.from('Bearer ' + (secret ?? ''));
  if (!secret || supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) {
    return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
  }
  if (!tossTestConfig()) return NextResponse.json({ error: 'GATEWAY_UNAVAILABLE' }, { status: 503 });
  const db = serviceClient();
  const pending = await db.from('payments').select('booking_id,state,bookings!inner(user_id)')
    .in('state', ['confirming','refunding']).lt('updated_at', new Date(Date.now() - 120_000).toISOString())
    .order('updated_at').limit(4);
  if (pending.error) return NextResponse.json({ error: 'DATABASE_UNAVAILABLE' }, { status: 503 });
  const outcomes = await Promise.allSettled(pending.data.map(async row => {
    const booking = Array.isArray(row.bookings) ? row.bookings[0] : row.bookings;
    if (!booking?.user_id) return 'manual_review';
    return row.state === 'confirming' ? recoverApproval(booking.user_id, row.booking_id) : processRefund(booking.user_id, row.booking_id, false);
  }));
  return NextResponse.json({ statuses: outcomes.map(result => result.status === 'fulfilled' ? result.value : 'retry') });
}
