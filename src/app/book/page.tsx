import { CalendarDays } from 'lucide-react';
import { BookingPicker } from '@/components/booking-picker';
import { courtAvailability } from '@/lib/booking/catalog';
import { dateKey, daysFromToday } from '@/lib/booking/format';

export const metadata = { title: '코트 예약' };
export const dynamic = 'force-dynamic';

export default async function Book({ searchParams }: { searchParams: Promise<{ day?: string; court?: string; start?: string; notice?: string }> }) {
  const query = await searchParams;
  const days = daysFromToday(31);
  const day = days.some(item => item.key === query.day) ? query.day! : dateKey();
  const slots = await courtAvailability(day).catch(() => null);
  return <main id="main" className="shell page">
    <header className="page-heading"><p className="eyebrow"><CalendarDays size={16} /> COURTLY 성수</p>
      <h1>코트 예약</h1><p>날짜를 고르고 원하는 코트와 시간을 선택하세요.</p>
    </header>
    {query.notice && <p className="notice" role="status">선택한 시간이 마감됐거나 예약할 수 없습니다. 다른 시간을 선택해 주세요.</p>}
    <BookingPicker days={days} initialDay={day} initial={slots} suggestedCourt={query.court} suggestedStart={query.start} />
  </main>;
}
