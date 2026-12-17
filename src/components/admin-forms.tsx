import { manageFacility } from '@/lib/booking/admin';
import { seoulDate, seoulTime } from '@/lib/booking/format';

type Court = { id: string; name: string; hourly_price: number };
type Settings = { opens: string; closes: string; full_refund_hours: number; partial_refund_hours: number; partial_refund_percent: number };

export function AdminForms({ facility, day, settings, courts, programs }: {
  facility: string; day: string; settings: Settings; courts: Court[]; programs: { id: string; title: string; starts_at: string; capacity: number }[];
}) {
  const hidden = (operation: string) => <><input type="hidden" name="facility" value={facility} /><input type="hidden" name="day" value={day} /><input type="hidden" name="operation" value={operation} /></>;
  const courtOptions = courts.map(court => <option value={court.id} key={court.id}>{court.name}</option>);
  return <aside className="workspace">
    <div className="work-title"><h2>운영 설정</h2></div>
    <form className="admin-form" action={manageFacility}>{hidden('settings')}<h3>운영 시간과 환불 기준</h3>
      <div className="grid grid-cols-2 gap-2">
        <label>운영 시작<input type="time" step="3600" name="open" defaultValue={settings.opens.slice(0,5)} required /></label>
        <label>운영 종료<input type="time" step="3600" name="close" defaultValue={settings.closes.slice(0,5)} required /></label>
      </div>
      <label>전액 환불 기한(시간 전)<input type="number" min="0" max="744" name="full" defaultValue={settings.full_refund_hours} required /></label>
      <label>부분 환불 기한(시간 전)<input type="number" min="0" max="744" name="partial" defaultValue={settings.partial_refund_hours} required /></label>
      <label>부분 환불 비율(%)<input type="number" min="0" max="100" name="percent" defaultValue={settings.partial_refund_percent} required /></label>
      <button className="action action-subtle">운영 설정 저장</button>
    </form>
    {courts.map(court => <form className="admin-form" action={manageFacility} key={court.id}>{hidden('price')}
      <input type="hidden" name="court" value={court.id} />
      <label>{court.name} 시간당 요금(원)<input type="number" name="price" min="100" max="1000000" defaultValue={court.hourly_price} required /></label>
      <button className="action action-subtle">요금 저장</button>
    </form>)}
    <form className="admin-form" action={manageFacility}>{hidden('closure')}<h3>휴무 · 예약 차단</h3>
      <label>적용 코트<select name="court"><option value="">전체 코트</option>{courtOptions}</select></label>
      <label>차단 시작<input type="datetime-local" name="start" required /></label>
      <label>차단 종료<input type="datetime-local" name="end" required /></label>
      <label>사유<input name="reason" maxLength={120} required /></label>
      <button className="action action-subtle">차단 등록</button>
    </form>
    <form className="admin-form" action={manageFacility}>{hidden('program')}<h3>프로그램 등록</h3>
      <label>분류<select name="kind"><option value="open_play">오픈플레이</option><option value="lesson">레슨</option></select></label>
      <label>코트<select name="court" required>{courtOptions}</select></label>
      <label>프로그램명<input name="title" maxLength={100} required /></label>
      <label>호스트 또는 코치<input name="host" maxLength={60} required /></label>
      <label>소개<textarea name="description" maxLength={1000} /></label>
      <label>프로그램 시작<input type="datetime-local" name="start" required /></label>
      <label>프로그램 종료<input type="datetime-local" name="end" required /></label>
      <div className="grid grid-cols-2 gap-2"><label>정원<input type="number" name="capacity" min="1" max="40" required /></label>
        <label>참가비(원)<input type="number" name="price" min="100" max="1000000" required /></label></div>
      <button className="action action-subtle">프로그램 등록</button>
    </form>
    {programs.map(program => <form className="admin-form" action={manageFacility} key={program.id}>{hidden('capacity')}
      <input type="hidden" name="program" value={program.id} />
      <label>{program.title} 정원 <span className="smallprint">{seoulDate(program.starts_at)} {seoulTime(program.starts_at)}</span>
        <input type="number" name="capacity" min="1" max="40" defaultValue={program.capacity} required /></label>
      <button className="action action-subtle">정원 저장</button>
    </form>)}
  </aside>;
}
