import 'server-only';
import { serviceClient } from '@/lib/auth/server';

export type Slot = { court_id: string; court_name: string; starts_at: string; price: number; available: boolean };
export type Program = {
  id: string; kind: 'open_play' | 'lesson'; title: string; description: string; host: string; court_name: string;
  starts_at: string; ends_at: string; capacity: number; remaining: number; fee: number;
};

export async function courtAvailability(day: string): Promise<Slot[]> {
  const { data, error } = await serviceClient().rpc('availability', { p_day: day });
  if (error) throw new Error('AVAILABILITY_UNAVAILABLE');
  return data as Slot[];
}

export async function programs(): Promise<Program[]> {
  const { data, error } = await serviceClient().rpc('program_catalog');
  if (error) throw new Error('PROGRAMS_UNAVAILABLE');
  return data as Program[];
}
