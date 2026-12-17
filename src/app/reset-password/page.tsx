import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { replacePassword } from '@/lib/auth/actions';
import { currentUser } from '@/lib/auth/server';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export const metadata = { title: '새 비밀번호' };
export default async function ResetPassword({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const user = await currentUser();
  if (!user || (await cookies()).get('courtly-recovery')?.value !== user.id) redirect('/login?mode=reset');
  const { error } = await searchParams;
  return <main id="main" className="shell page entry-page"><section className="entry-card">
    <h1>새 비밀번호</h1>
    {error && <p className="notice" role="status">비밀번호를 변경할 수 없습니다. 이전과 다른 비밀번호를 10자 이상으로 설정해 주세요.</p>}
    <form className="stack-form" action={replacePassword}><div><Label htmlFor="password">새 비밀번호</Label>
      <Input id="password" name="password" type="password" autoComplete="new-password" required minLength={10} maxLength={72} /></div>
      <button className="action action-primary">비밀번호 변경</button>
    </form>
  </section></main>;
}
