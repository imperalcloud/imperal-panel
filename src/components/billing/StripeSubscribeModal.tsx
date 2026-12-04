'use client';

import { useState, useEffect, useCallback } from 'react';
import { usePurchaseKey } from './usePurchaseKey';
import { loadStripe, Stripe } from '@stripe/stripe-js';
import { Elements, PaymentElement, useStripe, useElements } from '@stripe/react-stripe-js';
import { X, Loader2, CheckCircle, AlertCircle } from 'lucide-react';

// First-subscription checkout modal (mirror of StripeTopUpModal). The billing
// extension can't run Stripe Elements inside its declarative panel, so it emits
// a `__checkout__` action; ExtensionPage intercepts it and opens this modal.
// The card is captured here (setup_future_usage=off_session server-side), so
// renewals and in-panel upgrades work afterwards.

let stripePromise: Promise<Stripe | null> | null = null;

function getStripe(pk: string) {
  if (!stripePromise) stripePromise = loadStripe(pk);
  return stripePromise;
}

interface CheckoutInit {
  client_secret: string;
  payment_intent_id: string;
  publishable_key: string;
  amount_cents: number;
  plan_name: string;
}

function PayForm({ onSuccess, onError }: { onSuccess: () => void; onError: (msg: string) => void }) {
  const stripe = useStripe();
  const elements = useElements();
  const [loading, setLoading] = useState(false);

  const handleSubmit = useCallback(async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stripe || !elements) return;
    setLoading(true);

    const { error } = await stripe.confirmPayment({
      elements,
      confirmParams: { return_url: window.location.href },
      redirect: 'if_required',
    });

    if (error) {
      onError(error.message || 'Payment failed');
      setLoading(false);
    } else {
      onSuccess();
    }
  }, [stripe, elements, onSuccess, onError]);

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <PaymentElement options={{ layout: 'tabs' }} />
      <p className="text-xs text-gray-500">
        Your card is saved for renewals, cancel anytime; the plan stays active until period end.
      </p>
      <button
        type="submit"
        disabled={!stripe || loading}
        className="w-full py-2.5 px-4 bg-blue-600 hover:bg-blue-500 disabled:bg-gray-700 text-white rounded-lg font-medium transition-colors flex items-center justify-center gap-2"
      >
        {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
        {loading ? 'Processing...' : 'Subscribe'}
      </button>
    </form>
  );
}

interface Props {
  open: boolean;
  plan: string;            // plan slug, e.g. "pro" | "business"
  period?: string;         // "monthly" (default)
  onClose: () => void;
  onComplete: () => void;
}

export default function StripeSubscribeModal({ open, plan, period = 'monthly', onClose, onComplete }: Props) {
  const [init, setInit] = useState<CheckoutInit | null>(null);
  const [step, setStep] = useState<'loading' | 'pay' | 'confirming' | 'done' | 'error'>('loading');
  const [error, setError] = useState('');
  // one checkout = one key: a re-run of the effect is the same Stripe PaymentIntent (billing plan 2)
  const purchaseKey = usePurchaseKey(open, plan, period);

  // Create the first-period PaymentIntent as soon as the modal opens.
  useEffect(() => {
    if (!open || !plan) return;
    setStep('loading'); setInit(null); setError('');
    fetch('/api/billing/checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ plan, period, purchase_key: purchaseKey }),
    })
      .then(r => r.json())
      .then(data => {
        if (data.client_secret) {
          setInit(data);
          setStep('pay');
        } else {
          setError(data.detail || data.error || 'Could not start checkout');
          setStep('error');
        }
      })
      .catch(() => { setError('Network error'); setStep('error'); });
  }, [open, plan, period, purchaseKey]);

  const handlePaymentSuccess = useCallback(async () => {
    setStep('confirming');
    try {
      const res = await fetch('/api/billing/checkout-confirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ payment_intent_id: init?.payment_intent_id || '' }),
      });
      await res.json();
      // Payment succeeded either way, the Stripe webhook is the activation
      // backstop if this confirm call had an issue.
      setStep('done');
      setTimeout(() => { onComplete(); onClose(); }, 1500);
    } catch {
      setStep('done');
      setTimeout(() => { onComplete(); onClose(); }, 1500);
    }
  }, [init, onComplete, onClose]);

  if (!open) return null;

  const price = init ? `$${(init.amount_cents / 100).toFixed(2)}` : '';
  const planTitle = plan ? plan.charAt(0).toUpperCase() + plan.slice(1) : '';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60">
      <div className="bg-gray-900 border border-gray-800 rounded-xl shadow-2xl w-full max-w-md mx-4 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between p-4 border-b border-gray-800">
          <h2 className="text-lg font-semibold text-body">
            Subscribe to {planTitle}{price ? `, ${price}/${period === 'monthly' ? 'mo' : period}` : ''}
          </h2>
          <button onClick={onClose} className="text-gray-400 hover:text-body"><X className="w-5 h-5" /></button>
        </div>

        <div className="p-4 space-y-4">
          {step === 'loading' && (
            <div className="text-center py-8">
              <Loader2 className="w-12 h-12 text-blue-500 mx-auto mb-3 animate-spin" />
              <p className="text-body font-medium">Preparing checkout...</p>
            </div>
          )}

          {step === 'pay' && init && (
            <Elements
              stripe={getStripe(init.publishable_key)}
              options={{ clientSecret: init.client_secret, appearance: { theme: 'night', variables: { colorPrimary: '#3b82f6' } } }}
            >
              <PayForm
                onSuccess={handlePaymentSuccess}
                onError={msg => { setError(msg); setStep('error'); }}
              />
            </Elements>
          )}

          {step === 'confirming' && (
            <div className="text-center py-8">
              <Loader2 className="w-12 h-12 text-blue-500 mx-auto mb-3 animate-spin" />
              <p className="text-body font-medium">Activating your plan...</p>
            </div>
          )}

          {step === 'done' && (
            <div className="text-center py-8">
              <CheckCircle className="w-12 h-12 text-green-500 mx-auto mb-3" />
              <p className="text-body font-medium">Welcome to {planTitle}!</p>
              <p className="text-gray-400 text-sm">Your plan is active.</p>
            </div>
          )}

          {step === 'error' && (
            <div className="text-center py-8">
              <AlertCircle className="w-12 h-12 text-red-500 mx-auto mb-3" />
              <p className="text-body font-medium">Checkout failed</p>
              <p className="text-gray-400 text-sm">{error}</p>
              <button onClick={onClose} className="mt-4 text-blue-400 hover:text-blue-300 text-sm">Close</button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
