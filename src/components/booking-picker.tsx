'use client';

import { useEffect, useState } from 'react';
import { ArrowRight, CalendarDays, Clock3 } from 'lucide-react';
import type { Slot } from '@/lib/booking/catalog';
import { seoulTime, won } from '@/lib/booking/format';
import { reserveBooking } from '@/lib/booking/actions';

const slotKey = (slot: Slot) => slot.court_id + slot.starts_at;

export function BookingPicker({ days, initialDay, initial, suggestedCourt, suggestedStart }: {
  days: { key: string; label: string }[]; initialDay: string; initial: Slot[] | null;
  suggestedCourt?: string; suggestedStart?: string;
}) {
  const [day, setDay] = useState(initialDay);
  const [result, setResult] = useState({ day: initialDay, slots: initial, error: initial === null });
  const [active, setActive] = useState(suggestedCourt && suggestedStart ? suggestedCourt + suggestedStart : '');
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let pending: AbortController | undefined;
    let ended = false;
    async function refresh() {
      if (pending || document.visibilityState === 'hidden') return;
      const request = new AbortController();
      pending = request;
      try {
        const response = await fetch('/api/availability?day=' + day, { cache: 'no-store', signal: request.signal });
        if (!response.ok) throw new Error('Unavailable');
        const next: Slot[] = await response.json();
        if (!ended) setResult({ day, slots: next, error: false });
      } catch {
        if (!ended) setResult(value => ({ day, slots: value.day === day ? value.slots : null, error: true }));
      } finally {
        pending = undefined;
      }
    }
    void refresh();
    const timer = window.setInterval(refresh, 8000);
    window.addEventListener('online', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      ended = true;
      pending?.abort();
      window.clearInterval(timer);
      window.removeEventListener('online', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [day, reload]);

  function chooseDate(next: string) {
    setDay(next);
    setActive('');
    window.history.replaceState(null, '', '/book?day=' + next);
  }

  function chooseSlot(slot: Slot) {
    setActive(slotKey(slot));
    window.history.replaceState(null, '', '/book?' + new URLSearchParams({ day, court: slot.court_id, start: slot.starts_at }));
  }

  const loading = result.day !== day;
  const slots = loading ? [] : (result.slots ?? []);
  const selected = result.error ? undefined : slots.find(slot => slot.available && slotKey(slot) === active);
  const courts = [...new Map(slots.map(slot => [slot.court_id, slot.court_name]))];
  const times = [...new Set(slots.map(slot => slot.starts_at))];
  return <div className="booking-grid">
    <section className="workspace">
      <div className="work-title"><h2>날짜</h2><label className="date-field"><CalendarDays size={16} /><input aria-label="예약 날짜 직접 선택" type="date" min={days[0].key} max={days.at(-1)?.key} value={day} onChange={event => { if (event.target.value) chooseDate(event.target.value); }} /></label></div>
      <div className="date-rail" aria-label="예약 날짜">{days.slice(0, 7).map((item, index) =>
        <button type="button" key={item.key} aria-pressed={item.key === day} onClick={() => chooseDate(item.key)}>
          <small>{index === 0 ? '오늘' : item.label.split(' ').at(-1)?.replace(/[()]/g, '')}</small><strong>{item.key.slice(-2)}</strong>
        </button>
      )}</div>
      <div className="work-title schedule-title"><h2>코트 및 시간</h2><span><span className="signal-dot" /> 예약 가능</span></div>
      {loading && <p className="notice" role="status">예약 가능 시간을 확인하고 있습니다.</p>}
      {!loading && result.error && <div className="notice" role="status">시간표를 확인할 수 없습니다. <button type="button" className="inline-link" onClick={() => setReload(value => value + 1)}>다시 확인</button></div>}
      {active && !selected && !loading && !result.error && <p className="notice" role="status">선택한 시간이 마감됐습니다. 다른 시간을 선택해 주세요.</p>}
      {!loading && !result.error && !times.length && <p className="notice">표시할 운영 시간이 없습니다.</p>}
      {times.length > 0 && <table className="slot-table">
        <caption className="sr-only">코트별 예약 가능 시간과 요금</caption><thead><tr><th scope="col">시간</th>{courts.map(([id, name]) => <th scope="col" key={id}>{name}</th>)}</tr></thead>
        <tbody>{times.map(time => <tr key={time}><th scope="row">{seoulTime(time)}</th>{courts.map(([id, name]) => {
          const slot = slots.find(item => item.starts_at === time && item.court_id === id);
          return <td key={id}>{slot && <button type="button" className="slot" aria-pressed={Boolean(selected && slotKey(slot) === slotKey(selected))} disabled={!slot.available || result.error}
            aria-label={name + ' ' + seoulTime(time) + ' ' + (slot.available ? won(slot.price) : '마감')}
            onClick={() => chooseSlot(slot)}>{slot.available ? won(slot.price) : '마감'}</button>}</td>;
        })}</tr>)}</tbody>
      </table>}
    </section>
    <aside className="order-card booking-summary" data-selected={Boolean(selected)}>
      <div className="work-title"><h2>예약 정보</h2><Clock3 size={19} /></div>
      {selected ? <dl><div><dt>코트</dt><dd>{selected.court_name}</dd></div><div><dt>일시</dt><dd>{days.find(item => item.key === day)?.label} {seoulTime(selected.starts_at)}</dd></div><div><dt>이용 시간</dt><dd>60분</dd></div></dl>
        : <p>시간표에서 예약할 코트를 선택하세요.</p>}
      <div className="order-total"><span>결제 금액</span><strong>{selected ? won(selected.price) : '—'}</strong></div>
      <form action={reserveBooking}>
        <input type="hidden" name="court" value={selected?.court_id ?? ''} /><input type="hidden" name="start" value={selected?.starts_at ?? ''} /><input type="hidden" name="day" value={day} />
        <button className="action action-primary" disabled={!selected}>예약 계속하기 <ArrowRight size={18} /></button>
      </form>
      <p className="smallprint">결제 단계에 들어가면 선택한 시간을 최대 10분간 확보합니다.</p>
    </aside>
  </div>;
}
