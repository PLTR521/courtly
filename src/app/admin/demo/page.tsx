import { AdminDemo } from '@/components/admin-demo';
export const metadata = { title: '공개 관리자 체험' };
export default function Demo() {
  return <main id="main" className="shell page">
    <header className="page-heading"><p className="eyebrow">공개 관리자 체험</p><h1>운영 캘린더</h1><p>현재 탭에만 저장하는 가상 예약과 환불을 체험하세요.</p></header>
    <AdminDemo />
  </main>;
}
