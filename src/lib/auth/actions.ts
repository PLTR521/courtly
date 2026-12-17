'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { currentUser, requireUser, serviceClient, sessionClient } from './server';
import { safeDestination, siteUrl } from './config';

function value(form: FormData, key: string) {
  return String(form.get(key) ?? '');
}

function loginNotice(code: string, next = '/account'): never {
  redirect(`/login?notice=${encodeURIComponent(code)}&next=${encodeURIComponent(next)}`);
}

function callback(next: string) {
  const url = new URL('/auth/callback', siteUrl());
  url.searchParams.set('next', next);
  return url.toString();
}

export async function emailSignIn(form: FormData) {
  const next = safeDestination(value(form, 'next'));
  const client = await sessionClient();
  if (!client) loginNotice('unavailable', next);
  const { error } = await client.auth.signInWithPassword({ email: value(form, 'email').trim(), password: value(form, 'password') });
  if (error) loginNotice(error.code === 'email_not_confirmed' ? 'unconfirmed' : 'login_failed', next);
  redirect(next);
}

export async function emailSignUp(form: FormData) {
  const next = safeDestination(value(form, 'next'));
  const client = await sessionClient();
  if (!client) loginNotice('unavailable', next);
  const password = value(form, 'password');
  if (!form.has('consent') || password.length < 10 || password.length > 72) loginNotice('signup_input', next);
  const { error } = await client.auth.signUp({
    email: value(form, 'email').trim(), password,
    options: { emailRedirectTo: callback(next), data: { display_name: value(form, 'name').trim().slice(0, 60) } },
  });
  if (error) loginNotice('signup_failed', next);
  loginNotice('check_email', next);
}

export async function socialSignIn(form: FormData) {
  const next = safeDestination(value(form, 'next'));
  const provider = value(form, 'provider');
  if ((provider === 'google' && process.env.NEXT_PUBLIC_ENABLE_GOOGLE !== 'true') ||
      (provider === 'kakao' && process.env.NEXT_PUBLIC_ENABLE_KAKAO !== 'true') ||
      (provider !== 'google' && provider !== 'kakao')) loginNotice('provider_unavailable', next);
  const client = await sessionClient();
  if (!client) loginNotice('unavailable', next);
  const { data, error } = await client.auth.signInWithOAuth({ provider, options: { redirectTo: callback(next) } });
  if (error || !data.url) loginNotice('oauth_failed', next);
  redirect(data.url);
}

export async function startCustomerDemo() {
  if (process.env.ENABLE_CUSTOMER_DEMO !== 'true') loginNotice('provider_unavailable');
  if (await currentUser()) redirect('/account');
  const client = await sessionClient();
  if (!client) loginNotice('unavailable');
  const { error } = await client.auth.signInAnonymously({ options: { data: { display_name: '데모 회원' } } });
  if (error) loginNotice('demo_failed');
  redirect('/book');
}

export async function requestPasswordReset(form: FormData) {
  const client = await sessionClient();
  if (!client) loginNotice('unavailable');
  const { error } = await client.auth.resetPasswordForEmail(value(form, 'email').trim(), { redirectTo: callback('/reset-password') });
  if (error) loginNotice('reset_failed');
  loginNotice('reset_sent');
}

export async function replacePassword(form: FormData) {
  const jar = await cookies();
  const user = await currentUser();
  if (!user || jar.get('courtly-recovery')?.value !== user.id) loginNotice('oauth_failed');
  const client = await sessionClient();
  if (!client) loginNotice('unavailable');
  const password = value(form, 'password');
  if (password.length < 10 || password.length > 72) redirect('/reset-password?error=input');
  const { error } = await client.auth.updateUser({ password });
  if (error) redirect('/reset-password?error=failed');
  jar.delete('courtly-recovery');
  await client.auth.signOut({ scope: 'global' });
  loginNotice('password_updated');
}

export async function signOut() {
  const client = await sessionClient();
  if (client) {
    const { error } = await client.auth.signOut({ scope: 'local' });
    if (error) redirect('/account?notice=signout_failed');
  }
  redirect('/');
}

export async function updateProfile(form: FormData) {
  const user = await requireUser();
  const client = await sessionClient();
  const name = value(form, 'name').trim();
  if (!client || name.length < 1 || name.length > 60) redirect('/account?notice=profile_failed');
  const { error } = await client.from('profiles').update({ display_name: name }).eq('id', user.id);
  redirect(`/account?notice=${error ? 'profile_failed' : 'profile_saved'}`);
}

export async function closeAccount(form: FormData) {
  const user = await requireUser();
  if (value(form, 'confirmation').trim() !== '회원 탈퇴') redirect('/account?notice=confirm_delete');
  const { error } = await serviceClient().auth.admin.deleteUser(user.id);
  if (error) redirect('/account?notice=delete_blocked');
  await (await sessionClient())?.auth.signOut({ scope: 'local' });
  loginNotice('account_closed');
}
