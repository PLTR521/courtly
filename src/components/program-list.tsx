import { ArrowRight, CalendarDays, UsersRound } from 'lucide-react';
import { reserveBooking } from '@/lib/booking/actions';
import { programs } from '@/lib/booking/catalog';
import { seoulDate, seoulTime, won } from '@/lib/booking/format';

export async function ProgramList({ kind, notice, selected }: { kind: 'open_play' | 'lesson'; notice?: string; selected?: string }) {
  const open = kind === 'open_play';
  const events = await programs().then(rows => rows.filter(item => item.kind === kind)).catch(() => null);
  return <main id="main" className="shell page">
    <header className="page-heading"><p className="eyebrow"><CalendarDays size={16} /> COURTLY 성수</p>
      <h1>{open ? '오픈플레이' : '아카데미'}</h1>
      <p>{open ? '함께 칠 파트너가 필요한 날, 원하는 모임에 참가하세요.' : '처음 잡는 라켓부터 복식 풋워크까지, 코치와 함께 배워보세요.'}</p>
    </header>
    {notice && <p className="notice" role="status">{notice === 'full' ? '모집이 마감됐습니다. 다른 일정을 선택해 주세요.' : '현재 해당 프로그램을 예약할 수 없습니다.'}</p>}
    {!events && <p className="notice">일정을 불러오지 못했습니다. 잠시 후 다시 확인해 주세요.</p>}
    {events?.length === 0 && <p className="notice">현재 모집 중인 일정이 없습니다.</p>}
    <div className="event-list">
      {events?.map(event => <article key={event.id} className={selected === event.id ? 'event-row event-selected' : 'event-row'}>
        <div className="event-date"><strong>{seoulDate(event.starts_at)}</strong><span>{seoulTime(event.starts_at)}–{seoulTime(event.ends_at)}</span></div>
        <div className="event-description"><h2>{event.title}</h2><p>{event.description}</p><p>{open ? '호스트' : '코치'} {event.host} · {event.court_name}</p></div>
        <div className="event-book"><p><UsersRound size={17} /> {event.remaining > 0 ? '잔여 ' + event.remaining + ' / ' + event.capacity + '명' : '모집 마감'}</p>
          <strong>{won(event.fee)}</strong>
          <form action={reserveBooking}><input type="hidden" name="program" value={event.id} /><input type="hidden" name="back" value={kind} />
            <button className="action action-primary" disabled={event.remaining < 1}>{open ? '참가 신청' : '레슨 신청'} <ArrowRight size={18} /></button></form>
        </div>
      </article>)}
    </div>
  </main>;
}
