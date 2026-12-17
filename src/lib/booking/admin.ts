'use server';

import { redirect } from 'next/navigation';
import { adminFacilities, requireUser, serviceClient } from '@/lib/auth/server';
import { processRefund } from '@/lib/payments/orders';
import { idPattern, validDateKey } from './format';

export async function manageFacility(form: FormData) {
  const user = await requireUser('/admin');
  const field = (name: string) => String(form.get(name) ?? '').trim();
  const facility = field('facility');
  if (!(await adminFacilities()).includes(facility)) redirect('/admin?notice=forbidden');
  const day = field('day');
  const back = '/admin?' + new URLSearchParams({ facility, ...(validDateKey(day) && { day }) }).toString();
  const userFacility = { p_user: user.id, p_facility: facility };
  const db = serviceClient();
  const number = (name: string) => /^\d+$/.test(field(name)) ? Number(field(name)) : null;
  const seoul = (name: string) => {
    const time = field(name);
    return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(time) ? time + ':00+09:00' : null;
  };
  const court = field('court');
  const operation = field('operation');
  let result;
  switch (operation) {
    case 'price':
      result = await db.rpc('admin_court_price', { ...userFacility, p_court: court, p_price: number('price') });
      break;
    case 'settings':
      result = await db.rpc('admin_facility_settings', { ...userFacility, p_open: field('open'), p_close: field('close'),
        p_full: number('full'), p_partial: number('partial'), p_percent: number('percent') });
      break;
    case 'closure':
      result = await db.rpc('admin_closure', { ...userFacility, p_court: court || null, p_start: seoul('start'), p_end: seoul('end'), p_reason: field('reason') });
      break;
    case 'program':
      result = await db.rpc('admin_program', { ...userFacility, p_court: court, p_kind: field('kind'),
        p_title: field('title'), p_description: field('description'), p_host: field('host'),
        p_start: seoul('start'), p_end: seoul('end'), p_capacity: number('capacity'), p_fee: number('price') });
      break;
    case 'capacity':
      result = await db.rpc('admin_capacity', { ...userFacility, p_program: field('program'), p_capacity: number('capacity') });
      break;
    case 'refund': {
      const order = field('order');
      if (!idPattern.test(order)) redirect(back + '&notice=invalid');
      const status = await processRefund(user.id, order, true);
      redirect(back + '&notice=' + status);
    }
    default:
      redirect(back + '&notice=invalid');
  }
  redirect(back + '&notice=' + (result.error ? (result.error.message === 'ACTIVE_ORDERS' ? 'conflict' : 'invalid') : 'saved'));
}
