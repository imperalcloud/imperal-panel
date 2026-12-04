import { redirect } from 'next/navigation';
import ResetPasswordForm from '../_components/ResetPasswordForm';
import { gatewayUrl } from "@/lib/endpoints";
import { clientIpHeader } from '@/lib/client-ip';


export default async function ResetPasswordPage({ searchParams }: { searchParams?: Promise<{ token?: string; error?: string }> }) {
  const params = searchParams ? await searchParams : {};
  const token = typeof params?.token === 'string' ? params.token : '';
  const hadError = params?.error === '1';

  async function doReset(formData: FormData): Promise<void> {
    'use server';
    const t = (formData.get('token') as string) || '';
    const newPassword = (formData.get('new_password') as string) || '';
    let ok = false;
    try {
      const r = await fetch(`${gatewayUrl()}/v1/auth/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(await clientIpHeader()) },
        body: JSON.stringify({ token: t, new_password: newPassword }),
      });
      ok = r.ok;
    } catch {
      ok = false;
    }
    if (ok) redirect('/login?reset=1');
    redirect(`/reset-password?token=${encodeURIComponent(t)}&error=1`);
  }

  return (
    <div className="rounded-2xl border border-gray-800 bg-gray-900/70 backdrop-blur-xl shadow-2xl shadow-black/40 overflow-hidden">
      <div className="h-[3px] bg-gradient-to-r from-blue-500 via-blue-400 to-blue-500" />
      <div className="px-7 py-8">
        <div className="text-center mb-7">
          <img src="/imperal-logo-full-white.svg" alt="Imperal Cloud" className="w-44 h-auto mx-auto" />
          <p className="text-gray-300 text-sm font-medium mt-4 tracking-wide">Choose a new password</p>
        </div>

        {!token ? (
          <div className="space-y-4">
            <div className="px-4 py-3 rounded-xl bg-red-900/40 border border-red-700 text-red-300 text-sm text-center">
              This reset link is invalid or has expired.
            </div>
            <a href="/forgot-password" className="block text-center text-sm text-blue-400 hover:text-blue-300">Request a new link</a>
          </div>
        ) : (
          <>
            {hadError && (
              <div className="mb-4 px-4 py-3 rounded-xl bg-red-900/40 border border-red-700 text-red-300 text-sm text-center">
                That didn&apos;t work, the link may have expired. Request a new one.
              </div>
            )}
            <ResetPasswordForm action={doReset} token={token} />
            <a href="/login" className="block text-center text-sm text-gray-500 hover:text-gray-300 pt-4">Back to sign in</a>
          </>
        )}
      </div>
    </div>
  );
}
