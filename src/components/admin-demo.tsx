'use client';

import { useSyncExternalStore } from 'react';
import { CalendarRange, RotateCcw } from 'lucide-react';
import { won } from '@/lib/booking/format';

type DemoBooking = { id: number; time: string; title: string; member: string; court: string; total: number; cancelled: boolean };
const key = 'courtly-admin-example-v1';
const initial: DemoBooking[] = [
  { id: 1, time: '09:00', title: '코트 대관', member: '이하늘', court: '코트 01', total: 32000, cancelled: false },
  { id: 2, time: '10:00', title: '모닝 랠리 클럽', member: '정수빈', court: '코트 02', total: 16000, cancelled: false },
  { id: 3, time: '13:00', title: '코트 대관', member: '오세진', court: '코트 02', total: 36000, cancelled: false },
  { id: 4, time: '15:30', title: '첫 테니스 레슨', member: '김지윤', court: '코트 01', total: 45000, cancelled: false },
];
const seed = JSON.stringify(initial);
const listeners = new Set<() => void>();
let memory: string | null = null;
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
function snapshot() {
  if (memory !== null) return memory;
  try { return sessionStorage.getItem(key) ?? seed; } catch { return seed; }
}
function save(rows: DemoBooking[]) {
  memory = JSON.stringify(rows);
  try { sessionStorage.setItem(key, memory); } catch { /* This tab can continue in memory. */ }
  listeners.forEach(notify => notify());
}

export function AdminDemo() {
  const state = useSyncExternalStore(subscribe, snapshot, () => seed);
  let rows = initial;
  try {
    const stored = JSON.parse(state);
    if (Array.isArray(stored) && stored.length === initial.length && stored.every(row => typeof row?.cancelled === 'boolean')) {
      rows = initial.map((row, index) => ({ ...row, cancelled: stored[index].cancelled }));
    }
  } catch { /* Start from the sample again if tab data is corrupted. */ }
  const gross = rows.reduce((sum, row) => sum + row.total, 0);
  const refund = rows.filter(row => row.cancelled).reduce((sum, row) => sum + row.total, 0);
  return <>
    <div className="stat-rail" aria-live="polite">
      <div><span>확정 예약</span><strong>{rows.filter(row => !row.cancelled).length}건</strong></div>
      <div><span>테스트 결제액</span><strong>{won(gross)}</strong></div>
      <div><span>모의 환불액</span><strong>{won(refund)}</strong></div>
      <div><span>환불 차감 후</span><strong>{won(gross - refund)}</strong></div>
    </div>
    <section className="workspace">
      <div className="work-title"><h2 className="flex items-center gap-2"><CalendarRange size={19} /> 일일 예약</h2><button type="button" className="action action-subtle" onClick={() => save(initial)}><RotateCcw size={16} /> 초기화</button></div>
      <div className="admin-table-wrap" tabIndex={0}><table className="admin-table">
        <caption className="sr-only">관리자 체험용 가상 예약</caption>
        <thead><tr><th>시간</th><th>예약</th><th>코트</th><th>회원</th><th>결제액</th><th>처리</th></tr></thead>
        <tbody>{rows.map(row => <tr key={row.id}>
          <td><strong>{row.time}</strong></td><td>{row.title}</td><td>{row.court}</td><td>{row.member}</td><td>{won(row.total)}</td>
          <td>{row.cancelled ? <span className="status-text">취소 · 전액 환불</span> : <button type="button" className="action action-subtle" aria-label={row.time + ' ' + row.title + ' 취소'} onClick={() => save(rows.map(item => item.id === row.id ? { ...item, cancelled: true } : item))}>예약 취소</button>}</td>
        </tr>)}</tbody>
      </table></div>
    </section>
  </>;
}
