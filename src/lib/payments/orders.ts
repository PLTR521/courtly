import 'server-only';
import { serviceClient } from '@/lib/auth/server';
import { toss, TossError, tossTestConfig, type TossPayment } from './toss';

const terminalStates = new Set(['ABORTED', 'EXPIRED']);
const terminalErrors = new Set(['PAY_PROCESS_CANCELED', 'PAY_PROCESS_ABORTED', 'EXCEED_MAX_AUTH_COUNT', 'REJECT_CARD_PAYMENT', 'REJECT_CARD_COMPANY', 'EXPIRED_PAYMENT']);

function isOrder(payment: TossPayment, order: string, key: string, total: number) {
  return payment.orderId === order && payment.paymentKey === key && payment.totalAmount === total;
}

export async function approvePayment(user: string, order: string, key: string, amount: number) {
  if (!tossTestConfig()) return 'gateway_unavailable';
  const db = serviceClient();
  const { data: state, error } = await db.rpc('payment_begin', { p_user: user, p_order: order, p_key: key, p_amount: amount });
  if (error) return 'payment_invalid';
  if (state !== 'confirming') return state === 'paid' ? 'paid' : 'payment_recorded';

  let payment: TossPayment | null = null;
  let code: string | null = null;
  try {
    payment = await toss.confirm(order, key, amount);
  } catch (error) {
    if (error instanceof TossError) code = error.code;
    try { payment = await toss.lookup(key); } catch { /* An unavailable provider leaves the confirmation retryable. */ }
  }

  const verified = payment && isOrder(payment, order, key, amount) ? payment : null;
  const settled = verified?.status === 'DONE' && verified.balanceAmount === amount && verified.lastTransactionKey;
  const failed = (verified && terminalStates.has(verified.status)) || (!payment && code && terminalErrors.has(code));
  if (!settled && !failed) return 'payment_confirming';
  const { data, error: finishError } = await db.rpc('payment_finish', {
    p_order: order, p_key: key, p_transaction: settled || null, p_success: Boolean(settled), p_code: code,
  });
  return finishError ? 'payment_confirming' : data === 'paid' ? 'paid' : data === 'failed' ? 'payment_failed' : 'payment_recorded';
}

export async function recoverApproval(user: string, order: string) {
  const db = serviceClient();
  const booking = await db.from('bookings').select('total').eq('id', order).eq('user_id', user).maybeSingle();
  if (!booking.data) return 'payment_invalid';
  const payment = await db.from('payments').select('state,payment_key,updated_at').eq('booking_id', order).maybeSingle();
  if (payment.data?.state !== 'confirming' || !payment.data.payment_key) return 'payment_recorded';
  if (Date.now() - new Date(payment.data.updated_at).getTime() > 40 * 60 * 1000) {
    try {
      await toss.lookup(payment.data.payment_key);
    } catch (error) {
      if (error instanceof TossError && error.code === 'NOT_FOUND_PAYMENT') {
        const { data } = await db.rpc('payment_finish', {
          p_order: order, p_key: payment.data.payment_key, p_transaction: null, p_success: false, p_code: error.code,
        });
        if (data === 'failed') return 'payment_failed';
      }
    }
  }
  return approvePayment(user, order, payment.data.payment_key, booking.data.total);
}

export async function processRefund(user: string, order: string, isAdmin: boolean) {
  if (!tossTestConfig()) return 'gateway_unavailable';
  const db = serviceClient();
  const { data, error } = await db.rpc('refund_begin', { p_user: user, p_order: order, p_admin: isAdmin });
  if (error || !data) return 'cancel_failed';
  if (!data.refund_due || data.state === 'refunded' || data.state === 'partially_refunded') return 'cancelled';
  const { data: booking } = await db.from('bookings').select('total').eq('id', order).single();
  if (!booking || !data.payment_key) return 'refund_pending';

  let payment: TossPayment;
  try {
    payment = await toss.lookup(data.payment_key);
  } catch {
    return 'refund_pending';
  }
  if (!isOrder(payment, order, data.payment_key, booking.total)) return 'refund_pending';
  if (payment.status === 'DONE' && payment.balanceAmount === booking.total) {
    try {
      payment = await toss.cancel(order, data.payment_key, data.refund_due);
    } catch {
      try { payment = await toss.lookup(data.payment_key); } catch { return 'refund_pending'; }
    }
  }
  const cancellation = payment.cancels?.find(cancel => cancel.cancelStatus === 'DONE' && cancel.cancelAmount === data.refund_due && cancel.cancelReason === `COURTLY ${order}`);
  if (!isOrder(payment, order, data.payment_key, booking.total) || !cancellation || payment.balanceAmount !== booking.total - data.refund_due) return 'refund_pending';
  const { error: finishError } = await db.rpc('refund_finish', {
    p_order: order, p_transaction: cancellation.transactionKey, p_refunded: cancellation.cancelAmount,
  });
  return finishError ? 'refund_pending' : 'cancelled';
}
