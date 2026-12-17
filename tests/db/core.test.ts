import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { dateKey } from '@/lib/booking/format';

try { process.loadEnvFile('.env.local'); } catch { /* CI can supply explicitly configured local values. */ }
const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
if (!['http://127.0.0.1:54321','http://localhost:54321'].includes(url)) throw new Error('DB tests require a dedicated local COURTLY Supabase stack.');
const publicKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
const admin = createClient(url, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });
const facility = '10000000-0000-4000-8000-000000000001';
const court = '20000000-0000-4000-8000-000000000001';
const people: { id: string; client: typeof admin }[] = [];
const bookings = new Set<string>();
const program = randomUUID();
const lesson = randomUUID();
const origin = new Date(Date.now() + 8 * 86400000);
function slot(hour: string) { return new Date(dateKey(origin) + 'T' + hour + ':00+09:00').toISOString(); }

async function reserve(person: number, hour: string | null, programId: string | null = null) {
  const result = await admin.rpc('reserve', { p_user: people[person].id, p_court: programId ? null : court, p_start: hour && slot(hour), p_program: programId });
  if (result.data?.id) bookings.add(result.data.id);
  return result;
}
async function begin(person: number, order: string, key: string, price: number) {
  return admin.rpc('payment_begin', { p_user: people[person].id, p_order: order, p_key: key, p_amount: price });
}
async function finish(order: string, key: string, success: boolean, transaction: string | null) {
  return admin.rpc('payment_finish', { p_order: order, p_key: key, p_success: success, p_transaction: transaction });
}
async function paid(hour: string, person = 0) {
  const { data, error } = await reserve(person, hour);
  expect(error).toBeNull();
  const key = randomUUID();
  expect((await begin(person, data.id, key, data.total)).data).toBe('confirming');
  expect((await finish(data.id, key, true, randomUUID())).data).toBe('paid');
  return data;
}

beforeAll(async () => {
  for (let index = 0; index < 3; index++) {
    const credentials = { email: randomUUID() + '@courtly.test', password: 'Local-courtly-Test-' + randomUUID() };
    const { data, error } = await admin.auth.admin.createUser({ ...credentials, email_confirm: true, user_metadata: { display_name: '테스트 ' + index } });
    expect(error).toBeNull();
    const client = createClient(url, publicKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const auth = await client.auth.signInWithPassword(credentials);
    expect(auth.error).toBeNull();
    people.push({ id: data.user!.id, client });
  }
  const fixture = await admin.from('programs').insert([
    { id: program, court_id: court, kind: 'open_play', title: '오픈플레이 경합 테스트', host: '시험', starts_at: slot('15:00'), ends_at: slot('16:00'), capacity: 1, fee: 15000 },
    { id: lesson, court_id: court, kind: 'lesson', title: '레슨 경합 테스트', host: '시험', starts_at: slot('18:00'), ends_at: slot('19:00'), capacity: 1, fee: 28000 },
  ]);
  expect(fixture.error).toBeNull();
});

afterAll(async () => {
  if (bookings.size) {
    await admin.from('payments').delete().in('booking_id', [...bookings]);
    await admin.from('bookings').delete().in('id', [...bookings]);
  }
  await admin.from('programs').delete().in('id', [program, lesson]);
  for (const person of people) await admin.auth.admin.deleteUser(person.id);
});

describe('로컬 PostgreSQL / Supabase Auth', () => {
  it('동시 대관 요청에서 한 회원만 코트를 확보한다', async () => {
    const [a, b] = await Promise.all([reserve(0,'09:00'), reserve(1,'09:00')]);
    expect([a,b].filter(result => result.data?.id)).toHaveLength(1);
    expect([a,b].find(result => result.error)?.error?.message).toBe('SLOT_UNAVAILABLE');
    const availability = await admin.rpc('availability', { p_day: dateKey(origin) });
    expect(availability.data.find((row: { court_id: string; starts_at: string }) => row.court_id === court && new Date(row.starts_at).toISOString() === slot('09:00'))?.available).toBe(false);
  });

  it('결제 실패와 결제 기한 만료 뒤 같은 시간이 다시 예약된다', async () => {
    const { data: booking } = await reserve(0,'10:00');
    const key = randomUUID();
    expect((await begin(0, booking.id, key, booking.total)).data).toBe('confirming');
    expect((await finish(booking.id, key, false, null)).data).toBe('failed');
    expect((await reserve(1,'10:00')).data?.state).toBe('held');
    const pending = (await reserve(0,'11:00')).data;
    const edited = await admin.from('bookings').update({ expires_at: new Date(Date.now()-5000).toISOString() }).eq('id', pending.id);
    expect(edited.error).toBeNull();
    expect((await reserve(1,'11:00')).data?.state).toBe('held');
    expect((await admin.from('payments').select('state').eq('booking_id', pending.id).single()).data?.state).toBe('failed');
  });

  it('승인 중 재고를 유지하고 반복된 결제 승인에서 한 거래만 사용한다', async () => {
    const { data: booking } = await reserve(0,'12:00');
    const key = randomUUID();
    expect((await begin(0, booking.id, key, booking.total + 1)).error?.message).toBe('INVALID_ORDER');
    const results = await Promise.all([begin(0, booking.id, key, booking.total), begin(0, booking.id, key, booking.total)]);
    expect(results.map(result => result.data)).toEqual(['confirming', 'confirming']);
    expect((await begin(0, booking.id, randomUUID(), booking.total)).error?.message).toBe('PAYMENT_KEY_MISMATCH');
    await admin.from('bookings').update({ expires_at: new Date(Date.now()-5000).toISOString() }).eq('id', booking.id);
    expect((await reserve(1,'12:00')).error?.message).toBe('SLOT_UNAVAILABLE');
    const transaction = randomUUID();
    const settled = await Promise.all([finish(booking.id,key,true,transaction),finish(booking.id,key,true,randomUUID())]);
    expect(settled.map(result => result.data)).toEqual(['paid','paid']);
    expect((await admin.from('bookings').select('state').eq('id', booking.id).single()).data?.state).toBe('confirmed');
  });

  it('서버에서 전액·부분 환불을 계산하고 취소 요청을 반복해도 한 번 정산한다', async () => {
    const full = await paid('13:00');
    const rule = await admin.rpc('refund_begin',{ p_user: people[0].id, p_order: full.id });
    expect(rule.data?.refund_due).toBe(full.total);
    const settle = { p_order: full.id, p_transaction: randomUUID(), p_refunded: full.total };
    const outcomes = await Promise.all([admin.rpc('refund_finish',settle),admin.rpc('refund_finish',settle)]);
    expect(outcomes.map(result => result.data)).toEqual(['refunded','refunded']);
    expect((await reserve(1,'13:00')).data?.state).toBe('held');

    const part = await paid('14:00');
    try {
      const config = await admin.from('facilities').update({ full_refund_hours: 720, partial_refund_hours: 0 }).eq('id',facility);
      expect(config.error).toBeNull();
      const pending = await admin.rpc('refund_begin',{ p_user: people[0].id, p_order: part.id });
      expect(pending.data?.refund_due).toBe(Math.floor(part.total/2));
      expect((await admin.rpc('refund_finish',{ p_order: part.id, p_transaction: randomUUID(), p_refunded: part.total })).error?.message).toBe('REFUND_MISMATCH');
      expect((await admin.rpc('refund_finish',{ p_order: part.id, p_transaction: randomUUID(), p_refunded: pending.data.refund_due })).data).toBe('partially_refunded');
    } finally {
      await admin.from('facilities').update({ full_refund_hours: 24, partial_refund_hours: 3 }).eq('id',facility);
    }
  });

  it.each([['오픈플레이', program, '15:00'], ['레슨', lesson, '18:00']])('%s의 정원을 초과하지 않고 동일 회원 요청은 재사용한다', async (_, id, hour) => {
    const both = await Promise.all([reserve(0,null,id), reserve(1,null,id)]);
    const winner = both.findIndex(result => Boolean(result.data?.id));
    expect(winner).toBeGreaterThanOrEqual(0);
    expect(both[1-winner].error?.message).toBe('PROGRAM_FULL');
    expect((await reserve(winner,null,id)).data?.id).toBe(both[winner].data.id);
    expect((await reserve(2,hour)).error?.message).toBe('SLOT_UNAVAILABLE');
  });

  it('다른 회원의 프로필·예약·결제를 읽거나 관리자 함수를 호출할 수 없다', async () => {
    const order = await paid('16:00');
    const stranger = people[2];
    expect((await stranger.client.from('bookings').select('id').eq('id', order.id)).data).toEqual([]);
    expect((await stranger.client.from('profiles').select('display_name').eq('id', people[0].id)).data).toEqual([]);
    expect((await stranger.client.from('payments').select('state').eq('booking_id', order.id)).data).toEqual([]);
    expect((await people[0].client.from('payments').select('payment_key').eq('booking_id', order.id)).error).not.toBeNull();
    expect((await stranger.client.rpc('admin_court_price',{ p_user: stranger.id, p_facility: facility, p_court: court, p_price: 100 })).error).not.toBeNull();
    expect((await admin.rpc('admin_court_price',{ p_user: stranger.id, p_facility: facility, p_court: court, p_price: 100 })).error?.message).toBe('FORBIDDEN');
    expect((await admin.rpc('refund_begin',{ p_user: stranger.id, p_order: order.id, p_admin: true })).error?.message).toBe('FORBIDDEN');
  });

  it('운영자와 회원의 동일 시간 변경을 직렬화한다', async () => {
    const operator = people[2].id;
    expect((await admin.from('facility_admins').insert({ user_id: operator, facility_id: facility })).error).toBeNull();
    const closure = await Promise.all([reserve(0,'17:00'), admin.rpc('admin_closure',{
      p_user: operator, p_facility: facility, p_court: court, p_start: slot('17:00'), p_end: slot('18:00'), p_reason: '경합 검증',
    })]);
    expect(closure.filter(result => !result.error)).toHaveLength(1);
    await admin.from('closures').delete().eq('facility_id',facility).eq('reason','경합 검증').eq('starts_at',slot('17:00'));
  });
});
