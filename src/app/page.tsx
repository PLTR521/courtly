import Image from 'next/image';
import Link from 'next/link';
import { ArrowDownRight, ArrowRight, CalendarDays, Clock3, MapPin, UsersRound } from 'lucide-react';
import { courtAvailability, programs } from '@/lib/booking/catalog';
import { dateKey, seoulDate, seoulTime, won } from '@/lib/booking/format';

export const dynamic = 'force-dynamic';

export default async function Home() {
  const today = dateKey();
  const [availability, schedule] = await Promise.allSettled([courtAvailability(today), programs()]);
  const slots = availability.status === 'fulfilled' ? availability.value.filter(slot => slot.available) : [];
  const events = schedule.status === 'fulfilled' ? schedule.value : [];

  return (
    <main id="main">
      <div className="shell">
        <section className="hero" aria-labelledby="hero-title">
          <div className="hero-copy">
            <p className="eyebrow"><span className="signal-dot" /> 서울 성수 · 실내 테니스</p>
            <h1 id="hero-title">오늘, 코트에서<br />만나요<span>.</span></h1>
            <p className="hero-description">친구와 코트를 빌리고, 새로운 파트너와 랠리하고, 코치에게 한 수 배워보세요.</p>
            <Link className="action action-primary" href="/book">코트 예약하기 <ArrowRight size={19} /></Link>
          </div>
          <figure className="hero-photo">
            <Image src="/assets/courtly-seongsu.webp" alt="햇살이 비치는 테라코타색 실내 테니스 코트" fill sizes="(min-width: 950px) 58vw, 100vw" preload />
            <figcaption><MapPin size={14} /> COURTLY 성수 <span>시설 이미지</span></figcaption>
          </figure>
        </section>

        <section className="availability-strip" aria-labelledby="availability-title">
          <div className="availability-label"><CalendarDays size={24} /><div><h2 id="availability-title">오늘의 빈 코트</h2><p>{seoulDate(today + 'T12:00:00+09:00')}</p></div></div>
          <div className="quick-slots">
            {availability.status === 'rejected' && <p>현재 코트 시간을 불러올 수 없습니다.</p>}
            {availability.status === 'fulfilled' && !slots.length && <p>오늘 예약 가능한 시간이 없습니다.</p>}
            {slots.slice(0, 3).map(slot => (
              <Link key={slot.court_id + slot.starts_at} href={'/book?' + new URLSearchParams({ day: today, court: slot.court_id, start: slot.starts_at })}>
                <span>{seoulTime(slot.starts_at)}</span><small>{slot.court_name}</small>
              </Link>
            ))}
          </div>
          <Link href="/book" className="inline-link">전체 시간 보기 <ArrowRight size={17} /></Link>
        </section>

        <section className="program-section" aria-labelledby="program-title">
          <div className="section-heading"><div><p className="eyebrow">코트 프로그램</p><h2 id="program-title">같이 치면 더 재밌어요.</h2></div><ArrowDownRight size={33} aria-hidden /></div>
          {schedule.status === 'rejected' && <p className="notice">프로그램 일정을 불러오지 못했습니다.</p>}
          <div className="program-overview">
            {(['open_play', 'lesson'] as const).map(kind => {
              const event = events.find(item => item.kind === kind);
              const isOpen = kind === 'open_play';
              return <article key={kind} className="program-preview">
                <div className="program-preview-top"><span>{isOpen ? '오픈플레이' : '아카데미'}</span>{isOpen ? <UsersRound size={20} /> : <Clock3 size={20} />}</div>
                <h3>{event?.title ?? (isOpen ? '함께 칠 파트너를 만나세요' : '코치와 함께 기본기부터')}</h3>
                <p>{event ? seoulDate(event.starts_at) + ' ' + seoulTime(event.starts_at) + ' · ' + won(event.fee) + ' · ' + event.remaining + '자리 남음' : '등록된 일정은 프로그램에서 확인할 수 있어요.'}</p>
                <Link href={isOpen ? '/open-play' : '/academy'} className="inline-link">{isOpen ? '오픈플레이 일정' : '레슨 일정'} <ArrowRight size={16} /></Link>
              </article>;
            })}
          </div>
        </section>

        <section className="facility-section" id="facility">
          <div><p className="eyebrow">시설 이용 안내</p><h2>COURTLY 성수</h2><p>실내 하드코트 2면을 갖춘 가상의 테니스 시설입니다.</p></div>
          <dl><div><dt>예약 단위</dt><dd>1시간</dd></div><div><dt>코트 입장</dt><dd>예약 시간 10분 전 권장</dd></div><div><dt>준비물</dt><dd>라켓, 테니스화, 물</dd></div></dl>
        </section>
      </div>
    </main>
  );
}
