import Link from 'next/link';
import { CalendarDays, Settings2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { adminFacilities, requireUser, sessionClient } from '@/lib/auth/server';
import { closeAccount, signOut, updateProfile } from '@/lib/auth/actions';
import { abandonBooking, cancelBooking, refreshPayment } from '@/lib/booking/actions';
import { seoulDate, seoulTime, won } from '@/lib/booking/format';
import { requestTime } from '@/lib/request-time';

export const metadata = { title: '내 예약' };
const bookingLabels: Record<string, string> = { held: '결제 대기', confirmed: '예약 확정', expired: '만료', cancelled: '예약 취소' };
const paymentLabels: Record<string, string> = { pending: '미결제', confirming: '승인 확인 중', paid: '결제 완료', failed: '결제 실패', refunding: '환불 처리 중', partially_refunded: '부분 환불', refunded: '전액 환불' };
const notices: Record<string, string> = {
  paid: '테스트 결제를 승인하고 예약을 확정했습니다.', already_booked: '이미 이 일정으로 확정된 예약이 있습니다.',
  payment_confirming: '결제 승인 결과를 확인 중입니다. 예약 목록에서 상태를 다시 확인할 수 있습니다.',
  payment_failed: '결제가 실패했거나 중단되어 시간이 다시 열렸습니다.',
  payment_invalid: '결제 주문을 검증할 수 없습니다.',
  payment_recorded: '이미 처리된 결제입니다. 아래에서 현재 상태를 확인하세요.',
  cancelled: '예약 취소를 처리했습니다.', refund_pending: '환불을 처리 중입니다. 아래에서 결과를 다시 확인할 수 있습니다.',
  cancel_failed: '현재 이 예약을 취소할 수 없습니다.', gateway_unavailable: '토스 테스트 결제가 아직 설정되지 않았습니다.',
  profile_saved: '회원 정보를 저장했습니다.', profile_failed: '이름을 확인한 뒤 다시 저장해 주세요.',
  confirm_delete: '탈퇴 확인란에 회원 탈퇴를 입력해 주세요.',
  delete_blocked: '회원 탈퇴를 처리하지 못했습니다. 남은 예약과 처리 중인 결제·환불을 확인해 주세요.',
  signout_failed: '로그아웃을 완료하지 못했습니다. 다시 시도해 주세요.',
};

export default async function Account({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  const user = await requireUser();
  const client = (await sessionClient())!;
  const [booking, profile, facilities, query] = await Promise.all([
    client.from('bookings').select('id,label,state,starts_at,expires_at,total,payments(state,refunded,refund_due)').eq('user_id', user.id).order('created_at', { ascending: false }),
    client.from('profiles').select('display_name').eq('id', user.id).maybeSingle(),
    adminFacilities(),
    searchParams,
  ]);
  const message = query.notice ? notices[query.notice] : null;
  const now = requestTime();
  return <main id="main" className="shell page">
    <header className="page-heading"><p className="eyebrow"><CalendarDays size={16} /> 마이페이지</p><h1>내 예약</h1>
      <p>코트, 오픈플레이, 레슨의 예약과 결제 내역입니다.</p></header>
    {message && <p className="notice" role="status">{message}</p>}
    <div className="booking-grid">
      <section className="workspace"><div className="work-title"><h2>예약 및 결제</h2><Link href="/book" className="inline-link">새 예약</Link></div>
        {booking.error && <p className="notice">예약 내역을 불러올 수 없습니다.</p>}
        {booking.data?.length === 0 && <p className="empty">아직 예약이 없습니다.</p>}
        {booking.data?.map(row => {
          const payment = Array.isArray(row.payments) ? row.payments[0] : row.payments;
          const stale = row.state === 'held' && payment?.state === 'pending' && new Date(row.expires_at).getTime() <= now;
          return <article className="account-order" key={row.id}>
            <div><p className="status-text">{stale ? '만료' : bookingLabels[row.state]} · {stale ? '결제 시간 초과' : paymentLabels[payment?.state]}</p>
              <h3>{row.label}</h3><p>{seoulDate(row.starts_at)} {seoulTime(row.starts_at)} · {won(row.total)}</p>
              {payment?.refunded > 0 && <p>환불 금액 {won(payment.refunded)}</p>}
              <p className="smallprint">주문 {row.id}</p>
            </div>
            <div className="account-actions">
              {row.state === 'held' && !stale && payment?.state === 'pending' && <>
                <Link href={'/checkout/' + row.id} className="action action-primary">결제 계속</Link>
                <form action={abandonBooking}><input type="hidden" name="order" value={row.id} /><button className="action action-subtle">예약 포기</button></form>
              </>}
              {payment?.state === 'confirming' && <form action={refreshPayment}><input type="hidden" name="order" value={row.id} /><button className="action action-subtle">승인 다시 확인</button></form>}
              {payment?.state === 'refunding' && <form action={cancelBooking}><input type="hidden" name="order" value={row.id} /><button className="action action-subtle">환불 다시 확인</button></form>}
              {payment?.state === 'paid' && row.state === 'confirmed' && new Date(row.starts_at).getTime() > now &&
                <details className="cancel-details"><summary className="action action-subtle">예약 취소 · 환불</summary>
                  <p className="smallprint">취소 시점의 기준으로 환불 금액이 결정됩니다.</p>
                  <form action={cancelBooking}><input type="hidden" name="order" value={row.id} /><button className="action action-primary">예약 취소 확인</button></form>
                </details>}
            </div>
          </article>;
        })}
        <Link className="inline-link" href="/terms#refund">취소 및 환불 기준 보기</Link>
      </section>
      <aside className="order-card account-settings">
        <div className="work-title"><h2>회원 정보</h2><Settings2 size={19} /></div>
        <p>{user.is_anonymous ? '임시 데모 계정' : user.email || '소셜 로그인 계정'}</p>
        <form className="stack-form" action={updateProfile}><div><Label htmlFor="display-name">이름</Label><Input id="display-name" name="name" defaultValue={profile.data?.display_name ?? ''} maxLength={60} required /></div>
          <Button className="action action-subtle">정보 저장</Button></form>
        {facilities.length > 0 && <Link className="inline-link" href="/admin">운영자 페이지</Link>}
        <form action={signOut}><button className="action action-subtle">로그아웃</button></form>
        <details><summary>회원 탈퇴</summary><p>남은 예약과 환불 처리를 마친 뒤 탈퇴할 수 있습니다. 탈퇴하려면 아래에 회원 탈퇴를 입력하세요.</p>
          <form className="stack-form" action={closeAccount}><div><Label htmlFor="confirmation">탈퇴 확인</Label><Input id="confirmation" name="confirmation" required /></div><button className="action action-subtle">계정 삭제</button></form>
        </details>
      </aside>
    </div>
  </main>;
}
