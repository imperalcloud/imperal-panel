import { redirect } from 'next/navigation';
import SubmitButton from '../login/SubmitButton';
import { gatewayUrl } from "@/lib/endpoints";
import { clientIpHeader } from '@/lib/client-ip';


async function requestReset(formData: FormData): Promise<void> {
  'use server';
  const email = (formData.get('email') as string || '').trim().toLowerCase();
  if (email) {
    try {
      await fetch(`${gatewayUrl()}/v1/auth/forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(await clientIpHeader()) },
        body: JSON.stringify({ email }),
      });
    } catch {
      // fail-soft, never reveal backend state
    }
  }
  redirect('/forgot-password?sent=1');
}

export default async function ForgotPasswordPage({ searchParams }: { searchParams?: Promise<{ sent?: string }> }) {
  const sent = (searchParams ? await searchParams : {})?.sent === '1';

  return (
    <div className="rounded-2xl border border-gray-800 bg-gray-900/70 backdrop-blur-xl shadow-2xl shadow-black/40 overflow-hidden">
      <div className="h-[3px] bg-gradient-to-r from-blue-500 via-blue-400 to-blue-500" />
      <div className="px-7 py-8">
        <div className="text-center mb-7">
          <img src="/imperal-logo-full-white.svg" alt="Imperal Cloud" className="w-44 h-auto mx-auto" />
          <p className="text-gray-300 text-sm font-medium mt-4 tracking-wide">Reset your password</p>
        </div>

        {sent ? (
          <div className="space-y-4">
            <div className="px-4 py-3 rounded-xl bg-blue-900/30 border border-blue-800 text-blue-200 text-sm text-center">
              If that email is registered, we&apos;ve sent a reset link. Check your inbox.
            </div>
            <a href="/login" className="block text-center text-sm text-blue-400 hover:text-blue-300">Back to sign in</a>
          </div>
        ) : (
          <form action={requestReset} className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-gray-400 mb-1.5">Email</label>
              <input name="email" type="email" required autoFocus autoComplete="email" placeholder="your@email.com"
 className="field-chrome w-full px-4 py-3 rounded-xl border text-body focus:outline-none focus:border-blue-500 text-sm" />
            </div>
            <SubmitButton label="Send reset link" pendingLabel="Sending..." />
            <a href="/login" className="block text-center text-sm text-gray-500 hover:text-gray-300 pt-1">Back to sign in</a>
          </form>
        )}
      </div>
    </div>
  );
}
