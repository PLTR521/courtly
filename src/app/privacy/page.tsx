import Link from 'next/link';
export const metadata = { title: '개인정보 처리방침' };

export default function Privacy() {
  return <main id="main" className="shell page legal-page">
    <p className="eyebrow">COURTLY 데모 정책</p><h1>개인정보 처리방침</h1>
    <h2>1. 처리하는 정보와 용도</h2><p>이메일, 표시 이름, 계정 식별자는 가입과 인증, 프로필, 예약 내역 표시를 위해 처리합니다. Google 또는 카카오 로그인을 선택하면 인증 결과 및 계정 연결에 필요한 정보를 Supabase Auth를 통해 처리합니다.</p>
    <h2>2. 예약 및 테스트 결제</h2><p>일정, 금액, 테스트 주문과 거래 식별자, 처리 상태를 저장합니다. 카드 번호와 카드 인증 정보는 COURTLY 데이터베이스에 저장하지 않습니다. 테스트 결제 입력은 토스페이먼츠 결제창에서 처리합니다.</p>
    <h2>3. 쿠키 및 브라우저 저장소</h2><p>로그인 상태 유지에는 인증 쿠키를 사용합니다. 관리자 체험 데이터는 현재 브라우저 저장소에 보관되며 체험 화면에서 초기화할 수 있습니다.</p>
    <h2>4. 정보 수정과 삭제</h2><p><Link href="/account">내 예약</Link>에서 표시 이름을 변경하거나 탈퇴할 수 있습니다. 진행 중인 예약·결제·환불을 마치면 탈퇴가 가능합니다. 계정과 프로필을 삭제하고 남은 테스트 주문에서 계정 연결을 제거합니다.</p>
  </main>;
}
