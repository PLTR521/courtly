export const zone = 'Asia/Seoul';
export const idPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const won = (amount: number) => `${new Intl.NumberFormat('ko-KR').format(amount)}원`;
export const dateKey = (date: Date = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
export const seoulTime = (iso: string) => new Intl.DateTimeFormat('ko-KR', { timeZone: zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(iso));
export const seoulDate = (iso: string) => new Intl.DateTimeFormat('ko-KR', { timeZone: zone, month: 'long', day: 'numeric', weekday: 'short' }).format(new Date(iso));

export function daysFromToday(count: number) {
  const today = new Date(`${dateKey()}T00:00:00+09:00`).getTime();
  return Array.from({ length: count }, (_, index) => {
    const day = new Date(today + index * 86400000);
    return { key: dateKey(day), label: seoulDate(day.toISOString()) };
  });
}

export function validDateKey(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00+09:00`);
  return Number.isFinite(date.getTime()) && dateKey(date) === value;
}
