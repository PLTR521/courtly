'use server';

import { redirect } from 'next/navigation';
import { requireUser, serviceClient } from '@/lib/auth/server';
import { idPattern } from './format';
import { processRefund, recoverApproval } from '@/lib/payments/orders';

export async function reserveBooking(form: FormData) {
  const court = String(form.get('court') ?? '');
  const program = String(form.get('program') ?? '');
  const start = String(form.get('start') ?? '');
  const back = form.get('back') === 'lesson' ? '/academy' : program ? '/open-play' : '/book';
  const resume = new URL(back, 'https://courtly.invalid');
  if (program && idPattern.test(program)) resume.searchParams.set('selected', program);
  if (!program && idPattern.test(court) && Number.isFinite(Date.parse(start))) {
    resume.searchParams.set('court', court);
    resume.searchParams.set('start', start);
    const day = String(form.get('day') ?? '');
    if (/^\d{4}-\d{2}-\d{2}$/.test(day)) resume.searchParams.set('day', day);
  }
  const user = await requireUser(`${resume.pathname}${resume.search}`);
  if ((program && !idPattern.test(program)) || (!program && (!idPattern.test(court) || !Number.isFinite(Date.parse(start))))) {
    redirect(`${back}?notice=unavailable`);
  }
  const { data, error } = await serviceClient().rpc('reserve', {
    p_user: user.id, p_court: program ? null : court, p_start: program ? null : start, p_program: program || null,
  });
  if (error || !data?.id) redirect(`${back}?notice=${error?.message === 'PROGRAM_FULL' ? 'full' : 'unavailable'}`);
  if (data.state === 'confirmed') redirect('/account?notice=already_booked');
  redirect(`/checkout/${data.id}`);
}

export async function cancelBooking(form: FormData) {
  const user = await requireUser();
  const order = String(form.get('order') ?? '');
  if (!idPattern.test(order)) redirect('/account?notice=cancel_failed');
  const status = await processRefund(user.id, order, false);
  redirect(`/account?notice=${status}`);
}

export async function refreshPayment(form: FormData) {
  const user = await requireUser();
  const order = String(form.get('order') ?? '');
  if (!idPattern.test(order)) redirect('/account?notice=cancel_failed');
  const status = await recoverApproval(user.id, order);
  redirect(`/account?notice=${status}`);
}

export async function abandonBooking(form: FormData) {
  const user = await requireUser();
  const order = String(form.get('order') ?? '');
  if (idPattern.test(order)) await serviceClient().rpc('release_pending', { p_user: user.id, p_order: order });
  redirect('/account');
}
