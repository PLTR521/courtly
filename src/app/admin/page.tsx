import Link from 'next/link';
import { CalendarRange, Settings2 } from 'lucide-react';
import { adminFacilities, requireUser, serviceClient, sessionClient } from '@/lib/auth/server';
import { manageFacility } from '@/lib/booking/admin';
import { dateKey, seoulDate, seoulTime, validDateKey, won } from '@/lib/booking/format';
import { AdminForms } from '@/components/admin-forms';
import { requestTime } from '@/lib/request-time';

export const metadata = { title: '운영자 페이지' };
const notices: Record<string, string> = {
  saved: '운영 설정을 저장했습니다.', conflict: '기존 예약 또는 프로그램과 겹칩니다. 일정을 확인해 주세요.',
  invalid: '입력값을 확인해 주세요. 코트와 프로그램의 시간은 운영 시간에 포함되어야 합니다.',
  cancelled: '예약을 취소했습니다.', refund_pending: '토스 환불 결과를 확인 중입니다. 아래에서 다시 확인할 수 있습니다.',
  cancel_failed: '해당 예약은 취소할 수 없습니다.', gateway_unavailable: '토스 테스트 키를 설정한 후 환불할 수 있습니다.',
};
const bookingStates: Record<string, string> = { held: '결제 대기', confirmed: '확정', expired: '만료', cancelled: '취소' };
const paymentStates: Record<string, string> = { pending: '미결제', confirming: '승인 확인 중', paid: '승인', failed: '실패', refunding: '환불 진행 중', partially_refunded: '부분 환불', refunded: '전액 환불' };

export default async function Admin({ searchParams }: { searchParams: Promise<{ facility?: string; day?: string; court?: string; notice?: string }> }) {
  const user = await requireUser('/admin');
  const now = requestTime();
  const scope = await adminFacilities();
  if (!scope.length) return <main id="main" className="shell page"><h1 className="text-3xl font-bold">운영자 권한이 필요합니다.</h1><p className="notice">공개 관리자 체험을 이용할 수 있습니다.</p><Link href="/admin/demo" className="action action-primary">관리자 체험 열기</Link></main>;
  const query = await searchParams;
  const facility = query.facility && scope.includes(query.facility) ? query.facility : scope[0];
  const day = query.day && validDateKey(query.day) ? query.day : dateKey();
  const start = new Date(day + 'T00:00:00+09:00').getTime();
  const dates = Array.from({ length: 7 }, (_, index) => new Date(start + index * 86400000));
  const until = new Date(start + dates.length * 86400000);
  const db = serviceClient();
  const member = (await sessionClient())!;
  const [facilities, courtRows, bookingRows, members] = await Promise.all([
    db.from('facilities').select('id,name,opens,closes,full_refund_hours,partial_refund_hours,partial_refund_percent').in('id', scope).order('name'),
    db.from('courts').select('id,name,hourly_price').eq('facility_id', facility).order('name'),
    member.from('bookings').select('id,court_id,label,state,starts_at,expires_at,total,payments(state,refunded)').eq('facility_id', facility)
      .gte('starts_at', dates[0].toISOString()).lt('starts_at', until.toISOString()).order('starts_at'),
    db.rpc('admin_members', { p_user: user.id, p_facility: facility }),
  ]);
  const settings = facilities.data?.find(item => item.id === facility);
  const courts = courtRows.data ?? [];
  const courtFilter = courts.find(item => item.id === query.court)?.id;
  const bookings = (bookingRows.data ?? []).filter(row => !courtFilter || row.court_id === courtFilter)
    .map(row => ({ ...row, payment: Array.isArray(row.payments) ? row.payments[0] : row.payments }));
  const [programRows, closureRows] = await Promise.all([
    db.from('programs').select('id,title,starts_at,capacity').in('court_id', courts.map(court => court.id)).gte('ends_at', new Date().toISOString()).order('starts_at'),
    db.from('closures').select('id,reason,court_id,starts_at,ends_at').eq('facility_id', facility).gte('ends_at', new Date().toISOString()).order('starts_at'),
  ]);
  const settled = bookings.filter(row => ['paid','refunding','partially_refunded','refunded'].includes(row.payment?.state));
  const gross = settled.reduce((sum, row) => sum + row.total, 0);
  const refunded = settled.reduce((sum, row) => sum + (row.payment?.refunded ?? 0), 0);
  const message = query.notice ? notices[query.notice] : null;

  return <main id="main" className="shell page">
    <header className="page-heading"><p className="eyebrow"><Settings2 size={16} /> 시설 운영</p><h1>운영 캘린더</h1><p>{settings?.name ?? 'COURTLY'} · 선택한 날짜부터 7일의 예약과 테스트 거래</p></header>
    {message && <p className="notice" role="status">{message}</p>}
    {(facilities.error || courtRows.error || bookingRows.error || members.error || programRows.error || closureRows.error) && <p className="notice">일부 시설 데이터를 불러오지 못했습니다.</p>}
    <form className="admin-filters workspace" action="/admin">
      <label>시설<select name="facility" defaultValue={facility}>{facilities.data?.map(location => <option key={location.id} value={location.id}>{location.name}</option>)}</select></label>
      <div className="grid grid-cols-2 gap-2"><label>시작일<input type="date" name="day" defaultValue={day} required /></label>
        <label>코트<select name="court" defaultValue={courtFilter ?? ''}><option value="">전체</option>{courts.map(court => <option key={court.id} value={court.id}>{court.name}</option>)}</select></label></div>
      <button className="action action-primary"><CalendarRange size={16} /> 조회</button>
    </form>
    <div className="stat-rail mt-4">
      <div><span>확정 예약</span><strong>{bookings.filter(row => row.state === 'confirmed').length}건</strong></div>
      <div><span>결제액</span><strong>{won(gross)}</strong></div><div><span>환불액</span><strong>{won(refunded)}</strong></div><div><span>환불 차감 후</span><strong>{won(gross - refunded)}</strong></div>
    </div>
    <div className="admin-workspace">
      <div className="grid gap-4">
        <section className="workspace"><div className="work-title"><h2>주간 예약</h2></div>
          <div className="date-rail mb-4">{dates.map(date => {
            const key = dateKey(date);
            const total = bookings.filter(row => dateKey(new Date(row.starts_at)) === key && row.state === 'confirmed').length;
            return <a className="grid justify-items-center rounded-sm border border-border p-1 hover:border-primary" href={'#day-' + key} key={key}><strong>{key.slice(-2)}</strong><small>{total}건</small></a>;
          })}</div>
          {dates.map(date => {
            const key = dateKey(date);
            const rows = bookings.filter(row => dateKey(new Date(row.starts_at)) === key);
            return <section key={key} id={'day-' + key} className="border-t border-border py-3"><h3 className="mb-2 font-bold">{seoulDate(date.toISOString())}</h3>
              {!rows.length ? <p className="smallprint">예약 없음</p> :
                <div className="admin-table-wrap" tabIndex={0}><table className="admin-table"><caption className="sr-only">{key} 예약</caption>
                  <thead><tr><th>시간 / 예약</th><th>상태</th><th>요금</th><th>거래 처리</th></tr></thead>
                  <tbody>{rows.map(row => {
                    const stale = row.state === 'held' && row.payment?.state === 'pending' && new Date(row.expires_at).getTime() <= now;
                    return <tr key={row.id}><td><strong>{seoulTime(row.starts_at)}</strong> {row.label}</td><td>{stale ? '만료' : bookingStates[row.state]} · {stale ? '시간 초과' : paymentStates[row.payment?.state]}</td><td>{won(row.total)}{row.payment?.refunded > 0 && <small className="block">환불 {won(row.payment.refunded)}</small>}</td>
                      <td>{row.state === 'confirmed' && ['paid','refunding'].includes(row.payment?.state) ? <form action={manageFacility}><input type="hidden" name="facility" value={facility} /><input type="hidden" name="day" value={day} /><input type="hidden" name="order" value={row.id} /><button name="operation" value="refund" className="action action-subtle">{row.payment?.state === 'refunding' ? '환불 확인' : '강제 취소'}</button></form> : '—'}</td></tr>;
                  })}</tbody>
                </table></div>}
            </section>;
          })}
        </section>
        <section className="workspace"><div className="work-title"><h2>시설 이용 회원</h2></div>
          {members.data?.length ? <ul className="divide-y divide-border">{(members.data as { id: string; display_name: string; reservations: number }[]).map(row =>
            <li key={row.id} className="flex justify-between gap-2 py-2"><span>{row.display_name || '이름 미등록'}</span><span>예약 {row.reservations}건</span></li>)}</ul> : <p className="smallprint">표시할 회원이 없습니다.</p>}
        </section>
        <section className="workspace"><div className="work-title"><h2>휴무 및 차단</h2></div>
          {closureRows.data?.length ? <ul className="divide-y divide-border">{closureRows.data.map(item => <li key={item.id} className="py-2"><strong>{item.reason}</strong> <span className="smallprint">{courts.find(court => court.id === item.court_id)?.name ?? '전체 코트'} · {seoulDate(item.starts_at)} {seoulTime(item.starts_at)} – {seoulDate(item.ends_at)} {seoulTime(item.ends_at)}</span></li>)}</ul> : <p className="smallprint">예정된 휴무가 없습니다.</p>}
        </section>
      </div>
      {settings && <AdminForms facility={facility} day={day} settings={settings} courts={courts} programs={programRows.data ?? []} />}
    </div>
  </main>;
}
