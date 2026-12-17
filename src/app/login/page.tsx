import Link from 'next/link';
import { ArrowRight, LockKeyhole } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { emailSignIn, emailSignUp, requestPasswordReset, socialSignIn, startCustomerDemo } from '@/lib/auth/actions';
import { safeDestination } from '@/lib/auth/config';

export const metadata = { title: '로그인' };

const notices: Record<string, string> = {
  unavailable: '현재 로그인 서버에 연결할 수 없습니다.',
  login_failed: '이메일 또는 비밀번호를 확인해 주세요.',
  unconfirmed: '이메일 인증을 마친 뒤 로그인해 주세요.',
  signup_input: '이용약관에 동의하고 비밀번호를 10자 이상 입력해 주세요.',
  signup_failed: '가입을 진행할 수 없습니다. 입력값을 확인하거나 잠시 후 다시 시도해 주세요.',
  check_email: '가입 주소로 인증 링크를 요청했습니다. 메일을 확인해 주세요.',
  provider_unavailable: '이 로그인 방식은 아직 데모에 연결되지 않았습니다.',
  oauth_failed: '인증을 완료할 수 없습니다. 새 링크를 요청하거나 다시 로그인해 주세요.',
  reset_failed: '재설정 메일을 요청할 수 없습니다. 잠시 후 다시 시도해 주세요.',
  reset_sent: '등록된 이메일이면 비밀번호 재설정 링크가 발송됩니다.',
  password_updated: '비밀번호를 변경했습니다. 새 비밀번호로 로그인해 주세요.',
  account_closed: '회원 탈퇴를 완료했습니다.',
  demo_failed: '데모 계정을 시작할 수 없습니다. 잠시 후 다시 시도해 주세요.',
  payment_invalid: '결제 결과를 확인하려면 예약에 사용한 계정으로 로그인해 주세요.',
};

export default async function Login({ searchParams }: { searchParams: Promise<{ mode?: string; next?: string; notice?: string }> }) {
  const query = await searchParams;
  const next = safeDestination(query.next);
  const signup = query.mode === 'signup';
  const reset = query.mode === 'reset';
  const title = signup ? '회원가입' : reset ? '비밀번호 재설정' : '로그인';
  const url = (mode: string) => '/login?' + new URLSearchParams({ mode, next });
  const message = query.notice ? notices[query.notice] : null;
  return <main id="main" className="shell page entry-page">
    <section className="entry-card">
      <p className="eyebrow"><LockKeyhole size={16} /> COURTLY 계정</p>
      <h1>{title}</h1>
      {message && <p className="notice" role="status">{message}</p>}
      <form className="stack-form" action={signup ? emailSignUp : reset ? requestPasswordReset : emailSignIn}>
        <input type="hidden" name="next" value={next} />
        {signup && <div><Label htmlFor="name">이름</Label><Input id="name" name="name" required maxLength={60} autoComplete="name" /></div>}
        <div><Label htmlFor="email">이메일</Label><Input id="email" name="email" type="email" required autoComplete="email" /></div>
        {!reset && <div><Label htmlFor="password">비밀번호</Label><Input id="password" name="password" type="password" required minLength={signup ? 10 : 1} maxLength={72} autoComplete={signup ? 'new-password' : 'current-password'} /></div>}
        {signup && <label className="consent"><input type="checkbox" name="consent" required /> <span><Link href="/terms">이용약관</Link>과 <Link href="/privacy">개인정보 처리방침</Link>에 동의합니다.</span></label>}
        <Button className="action action-primary" type="submit">{reset ? '재설정 메일 요청' : title} <ArrowRight size={18} /></Button>
      </form>
      {!signup && !reset && <div className="oauth-buttons">
        <form action={socialSignIn}>
          <input type="hidden" name="next" value={next} />
          <Button className="action action-subtle" name="provider" value="google" disabled={process.env.NEXT_PUBLIC_ENABLE_GOOGLE !== 'true'}>Google로 로그인</Button>
          <Button className="action action-kakao" name="provider" value="kakao" disabled={process.env.NEXT_PUBLIC_ENABLE_KAKAO !== 'true'}>카카오로 로그인</Button>
        </form>
        {(process.env.NEXT_PUBLIC_ENABLE_GOOGLE !== 'true' || process.env.NEXT_PUBLIC_ENABLE_KAKAO !== 'true') && <p className="smallprint">비활성화된 소셜 로그인은 공급자 설정을 기다리고 있습니다.</p>}
      </div>}
      <div className="form-links">
        {signup || reset ? <Link href={url('signin')}>로그인으로 돌아가기</Link> : <><Link href={url('signup')}>회원가입</Link><Link href={url('reset')}>비밀번호 찾기</Link></>}
      </div>
      {!signup && !reset && process.env.ENABLE_CUSTOMER_DEMO === 'true' && <form action={startCustomerDemo}>
        <Button className="action action-subtle">고객 데모 체험</Button>
        <p className="smallprint mt-2">이메일 없이 이 브라우저에 연결되는 임시 계정입니다.</p>
      </form>}
    </section>
  </main>;
}
