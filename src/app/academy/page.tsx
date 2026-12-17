import { ProgramList } from '@/components/program-list';
export const metadata = { title: '아카데미' };
export const dynamic = 'force-dynamic';
export default async function Academy({ searchParams }: { searchParams: Promise<{ notice?: string; selected?: string }> }) {
  return <ProgramList kind="lesson" {...await searchParams} />;
}
