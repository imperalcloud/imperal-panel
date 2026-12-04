import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { exchangeCode } from '@/lib/gateway';

export default async function CallbackPage({
  searchParams,
}: {
  searchParams: Promise<{ code?: string; error?: string }>;
}) {
  const params = await searchParams;

  if (params.error) redirect(`/login?error=${params.error}`);

  const code = params.code;
  if (!code) redirect('/login?error=missing_code');

  const result = await exchangeCode(code);
  if (!result) redirect('/login?error=expired');

  const cookieStore = await cookies();
  cookieStore.set(process.env.SESSION_COOKIE_NAME || '__sl_session', result.session_token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    maxAge: 7 * 24 * 60 * 60,
    path: '/',
  });

  redirect('/assistant');
}
