import { type NextRequest, NextResponse } from 'next/server';
import { courtAvailability } from '@/lib/booking/catalog';
import { validDateKey } from '@/lib/booking/format';

export async function GET(request: NextRequest) {
  const day = request.nextUrl.searchParams.get('day') ?? '';
  if (!validDateKey(day)) return NextResponse.json({ error: 'INVALID_DATE' }, { status: 400 });
  try {
    return NextResponse.json(await courtAvailability(day), { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json({ error: 'AVAILABILITY_UNAVAILABLE' }, { status: 503 });
  }
}
