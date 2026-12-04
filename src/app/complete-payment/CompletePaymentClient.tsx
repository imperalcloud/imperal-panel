'use client';

import { useState, useEffect, useCallback } from 'react';
import { loadStripe, Stripe } from '@stripe/stripe-js';
import { Elements, PaymentElement, useStripe, useElements } from '@stripe/react-stripe-js';
import { Loader2, AlertCircle, ShieldCheck } from 'lucide-react';

// Fixes the 2026-07-29 "add a payment method to finish setting up your
// account" dead end: previously that message appeared on the LOGIN screen
// with no way to act on it. This page is where the user actually lands now.
//
// IMPORTANT (owner rule, 2026-07-29): this is a CARD-ONLY gate by design
// paid-plan signups must have a verified card, no exceptions, no "stay on
// Free instead" escape hatch. An earlier version of this page had a Free
// bypass button; it has been removed on purpose. Do not re-add it without
// an explicit product decision, it defeats the entire point of the gate.

let stripePromise: Promise<Stripe | null> | null = null;
function getStripe(pk: string) {
  if (!stripePromise) stripePromise = loadStripe(pk);
  return stripePromise;
}

interface PlanInfo {
  email: string;
  plan: string;
  price_usd: number | null;
}

interface SetupInit {
  client_secret: string;
  publishable_key: string;
}

function CardForm({
  token,
  onError,
  onRelogin,
}: {
  token: string;
  onError: (m: string) => void;
  onRelogin: (m: string) => void;
}) {
  const stripe = useStripe();
  const elements = useElements();
  const [loading, setLoading] = useState(false);
  const [succeeded, setSucceeded] = useState(false);

  const handleSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      if (!stripe || !elements) return;
      setLoading(true);

      const { error, setupIntent } = await stripe.confirmSetup({
        elements,
        confirmParams: { return_url: window.location.href },
        redirect: 'if_required',
      });

      if (error) {
        onError(error.message || 'Card verification failed. Try another card.');
        setLoading(false);
        return;
      }
      if (setupIntent?.status !== 'succeeded') {
        onError('Card verification did not complete. Try again.');
        setLoading(false);
        return;
      }

      try {
        const pmId =
          typeof setupIntent.payment_method === 'string' ? setupIntent.payment_method : setupIntent.payment_method?.id;
        const res = await fetch('/api/setup/activate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ t: token, payment_method_id: pmId }),
        });
        const data = await res.json();

        // 202 = card verified + plan activated, but the automatic session
        // handoff itself didn't complete (rare -- e.g. a DB replication
        // blip). The card step is NOT a failure here; never show a scary
        // red error for it -- tell the user plainly what happened and give
        // them a one-click way to finish (log in again, land right back in).
        if (res.status === 202) {
          onRelogin(data.error || 'Your card was saved. Please log in to continue.');
          setLoading(false);
          return;
        }
        if (!res.ok) {
          onError(data.error || 'Could not finish setup');
          setLoading(false);
          return;
        }

        // Real success -- show a visible confirmation before handing off,
        // so the user actually SEES that the card was verified and the
        // plan activated instead of an instant, unexplained page jump.
        setSucceeded(true);
        setTimeout(() => {
          window.location.href = data.redirect || '/assistant';
        }, 1100);
      } catch {
        onError('Network error finishing setup');
        setLoading(false);
      }
    },
    [stripe, elements, token, onError, onRelogin]
  );

  if (succeeded) {
    return (
      <div className="flex flex-col items-center gap-3 py-4 text-center">
        <ShieldCheck className="w-8 h-8 text-emerald-400" />
        <p className="text-sm font-medium text-body">Card verified, your plan is active.</p>
        <p className="text-xs text-gray-400">Taking you to your dashboard…</p>
        <Loader2 className="w-4 h-4 animate-spin text-gray-500" />
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <PaymentElement options={{ layout: 'tabs' }} />
      <button
        type="submit"
        disabled={!stripe || loading}
        className="w-full py-2.5 px-4 bg-blue-600 hover:bg-blue-500 disabled:bg-gray-700 text-white rounded-lg font-medium transition-colors flex items-center justify-center gap-2"
      >
        {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
        {loading ? 'Verifying…' : 'Verify card & continue, $0 charged today'}
      </button>
    </form>
  );
}

export default function CompletePaymentClient({ token }: { token: string }) {
  const [status, setStatus] = useState<'loading' | 'ready' | 'expired' | 'error' | 'relogin'>('loading');
  const [info, setInfo] = useState<PlanInfo | null>(null);
  const [setupInit, setSetupInit] = useState<SetupInit | null>(null);
  const [error, setError] = useState('');
  const [reloginMsg, setReloginMsg] = useState('');

  useEffect(() => {
    if (!token) {
      setStatus('expired');
      return;
    }
    (async () => {
      try {
        const infoRes = await fetch(`/api/setup/plan-info?t=${encodeURIComponent(token)}`);
        if (!infoRes.ok) {
          setStatus('expired');
          return;
        }
        const infoData = (await infoRes.json()) as PlanInfo;
        setInfo(infoData);

        const setupRes = await fetch('/api/setup/payment-setup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ t: token }),
        });
        const setupData = await setupRes.json();
        if (!setupRes.ok || !setupData.client_secret) {
          setError(setupData.detail || setupData.error || 'Could not start card setup');
          setStatus('error');
          return;
        }
        setSetupInit(setupData);
        setStatus('ready');
      } catch {
        setError('Network error');
        setStatus('error');
      }
    })();
  }, [token]);

  if (status === 'loading') {
    return (
      <div className="rounded-2xl border border-gray-800 bg-gray-900/70 p-8 text-center">
        <Loader2 className="w-6 h-6 animate-spin mx-auto text-gray-400" />
      </div>
    );
  }

  if (status === 'expired') {
    return (
      <div className="rounded-2xl border border-gray-800 bg-gray-900/70 p-8 text-center space-y-4">
        <AlertCircle className="w-8 h-8 mx-auto text-amber-400" />
        <h1 className="text-lg font-semibold">This setup link has expired</h1>
        <p className="text-gray-400 text-sm">
          For your security this link only lasts 15 minutes. Log in again with your email and password and
          you&apos;ll be brought straight back here to finish adding your card.
        </p>
        <a
          href="/login"
          className="inline-block w-full py-2.5 px-4 bg-blue-600 hover:bg-blue-500 text-white rounded-lg font-medium transition-colors"
        >
          Back to login
        </a>
      </div>
    );
  }

  if (status === 'relogin') {
    return (
      <div className="rounded-2xl border border-gray-800 bg-gray-900/70 p-8 text-center space-y-4">
        <ShieldCheck className="w-8 h-8 mx-auto text-emerald-400" />
        <h1 className="text-lg font-semibold">Card verified, your plan is active</h1>
        <p className="text-gray-400 text-sm">
          {reloginMsg || 'Your card was saved and your plan is now active.'} You just need to log in once more to
          open your dashboard, nothing else to do.
        </p>
        <a
          href="/login"
          className="inline-block w-full py-2.5 px-4 bg-blue-600 hover:bg-blue-500 text-white rounded-lg font-medium transition-colors"
        >
          Log in
        </a>
      </div>
    );
  }

  const planLabel = info?.plan ? info.plan.charAt(0).toUpperCase() + info.plan.slice(1) : 'your plan';
  const priceLabel = info?.price_usd != null ? `$${info.price_usd.toFixed(0)}/mo` : '';

  return (
    <div className="rounded-2xl border border-gray-800 bg-gray-900/70 backdrop-blur-xl shadow-2xl shadow-black/40 overflow-hidden">
      <div className="h-[3px] bg-gradient-to-r from-blue-500 via-blue-400 to-blue-500" />
      <div className="px-7 py-8 space-y-5">
        <div className="text-center space-y-2">
          <h1 className="text-xl font-bold tracking-tight">
            One step left, add your card to activate {planLabel}
          </h1>
          <p className="text-gray-400 text-sm">
            You signed up for the {planLabel} plan{priceLabel && <> ({priceLabel})</>}, and a verified card is required
            to activate any paid plan. Here&apos;s exactly what happens with your money:
          </p>
        </div>

        <ul className="text-sm text-gray-300 space-y-2 bg-app/60 rounded-xl p-4 border border-gray-800">
          <li>
            <ShieldCheck className="inline w-4 h-4 text-emerald-400 mr-1.5 -mt-0.5" />
            <strong className="text-body">Nothing is charged today.</strong> We only verify the card is real and
            usable ($0 authorization, refunded/released instantly by your bank).
          </li>
          <li>
            <ShieldCheck className="inline w-4 h-4 text-emerald-400 mr-1.5 -mt-0.5" />
            <strong className="text-body">Your 10,000 free starter credits</strong> are already in your account from
            signup, verifying the card doesn&apos;t add or remove any of them.
          </li>
          <li>
            <ShieldCheck className="inline w-4 h-4 text-emerald-400 mr-1.5 -mt-0.5" />
            <strong className="text-body">{planLabel} billing ({priceLabel || 'plan price'}) starts in 30 days</strong>,
            and only if you keep using the account, you&apos;ll get a reminder first, and you can cancel anytime from
            Settings before then.
          </li>
        </ul>

        {status === 'error' && (
          <div className="px-4 py-3 rounded-xl bg-red-900/40 border border-red-700 text-red-300 text-sm text-center">
            {error}
          </div>
        )}

        {status === 'ready' && setupInit && (
          <Elements
            stripe={getStripe(setupInit.publishable_key)}
            options={{ clientSecret: setupInit.client_secret, appearance: { theme: 'night' } }}
          >
            <CardForm
              token={token}
              onError={(m) => setError(m)}
              onRelogin={(m) => {
                setReloginMsg(m);
                setStatus('relogin');
              }}
            />
          </Elements>
        )}

        <p className="text-center text-xs text-gray-500">
          A verified card is required to activate {planLabel}, there&apos;s no way around this step for a paid
          plan. Nothing is charged today; you&apos;re only confirming the card is valid.
        </p>
      </div>
    </div>
  );
}
