import { ProgramList } from '@/components/program-list';
export const metadata = { title: '오픈플레이' };
export const dynamic = 'force-dynamic';
export default async function OpenPlay({ searchParams }: { searchParams: Promise<{ notice?: string; selected?: string }> }) {
  return <ProgramList kind="open_play" {...await searchParams} />;
}
