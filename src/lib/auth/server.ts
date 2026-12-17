import 'server-only';
import { createServerClient } from '@supabase/ssr';
import { createClient } from '@supabase/supabase-js';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import { publicAuthConfig } from './config';

export async function sessionClient() {
  const config = publicAuthConfig();
  if (!config) return null;
  const jar = await cookies();
  return createServerClient(config.url, config.key, {
    cookies: {
      getAll: () => jar.getAll(),
      setAll(values) {
        try {
          values.forEach(({ name, value, options }) => jar.set(name, value, options));
        } catch {
          // Server components delegate refresh cookie updates to the request proxy.
        }
      },
    },
  });
}

export function serviceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!url || !secret) throw new Error('DATABASE_NOT_CONFIGURED');
  return createClient(url, secret, { auth: { autoRefreshToken: false, persistSession: false } });
}

export const currentUser = cache(async () => {
  const client = await sessionClient();
  if (!client) return null;
  const { data, error } = await client.auth.getUser();
  return error ? null : data.user;
});

export async function requireUser(next = '/account') {
  const user = await currentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(next)}`);
  return user;
}

export async function adminFacilities() {
  const client = await sessionClient();
  if (!client) return [];
  const { data } = await client.from('facility_admins').select('facility_id');
  return (data ?? []).map(row => row.facility_id as string);
}
