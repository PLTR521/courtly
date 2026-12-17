import type { Metadata, Viewport } from 'next';
import Link from 'next/link';
import { ArrowUpRight, CircleUserRound, CalendarDays, GraduationCap, UsersRound } from 'lucide-react';
import { currentUser } from '@/lib/auth/server';
import { PwaRegistration } from '@/components/pwa-registration';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'COURTLY | 서울 성수 실내 테니스', template: '%s | COURTLY' },
  description: 'COURTLY 성수 실내 테니스 코트 대관, 오픈플레이, 아카데미 포트폴리오 데모.',
  manifest: '/manifest.webmanifest',
  icons: { icon: '/icon.svg', apple: '/assets/icon-192.png' },
};

export const viewport: Viewport = { themeColor: '#f8f5ed' };

const navigation = [
  { href: '/book', label: '코트 예약', icon: CalendarDays },
  { href: '/open-play', label: '오픈플레이', icon: UsersRound },
  { href: '/academy', label: '아카데미', icon: GraduationCap },
];

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const user = await currentUser();
  const account = { href: user ? '/account' : '/login', label: user ? '내 예약' : '로그인' };
  return <html lang="ko">
    <body>
      <a href="#main" className="skip-link">본문으로 이동</a>
      <header className="site-header">
        <div className="shell nav-wrap">
          <Link href="/" className="wordmark" aria-label="COURTLY 홈"><span className="brand-mark" aria-hidden /> COURTLY</Link>
          <nav className="desktop-nav" aria-label="주 메뉴">
            {navigation.map(item => <Link key={item.href} href={item.href}>{item.label}</Link>)}
            <Link href="/#facility">시설 안내</Link>
          </nav>
          <div className="nav-end"><span className="demo-tag">포트폴리오 데모</span><Link className="account-link" href={account.href}><CircleUserRound size={19} /> <span>{account.label}</span></Link></div>
        </div>
      </header>
      {children}
      <footer className="site-footer"><div className="shell footer-inner">
        <div><Link href="/" className="wordmark"><span className="brand-mark" aria-hidden /> COURTLY</Link><p>가상 시설을 기반으로 자체 개발한 예약·결제 데모</p></div>
        <nav aria-label="서비스 정책"><Link href="/terms">이용약관</Link><Link href="/privacy">개인정보 처리방침</Link><Link href="/admin/demo">관리자 체험 <ArrowUpRight size={13} /></Link></nav>
      </div></footer>
      <nav className="mobile-nav" aria-label="모바일 주 메뉴">
        {navigation.map(({ href, icon: Icon, label }) => <Link key={href} href={href}><Icon size={20} />{label}</Link>)}
        <Link href={account.href}><CircleUserRound size={20} />{account.label}</Link>
      </nav>
      <PwaRegistration />
    </body>
  </html>;
}
