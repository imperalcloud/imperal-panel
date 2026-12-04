'use client';

import { useState, useEffect, useCallback } from 'react';
import { usePurchaseKey } from './usePurchaseKey';
import { loadStripe, Stripe } from '@stripe/stripe-js';
import { Elements, PaymentElement, useStripe, useElements } from '@stripe/react-stripe-js';
import { X, Loader2, CheckCircle, AlertCircle } from 'lucide-react';

interface Tier { tokens: number; price_cents: number; label: string; }
interface Config { publishable_key: string; tiers: Tier[]; custom_min_cents: number; custom_max_cents: number; token_rate: number; }

let stripePromise: Promise<Stripe | null> | null = null;

function getStripe(pk: string) {
  if (!stripePromise) stripePromise = loadStripe(pk);
  return stripePromise;
}

// ── Inner form (inside Elements provider) ────────────────────────────

function CheckoutForm({ onSuccess, onError }: { onSuccess: () => void; onError: (msg: string) => void }) {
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
      <label className="flex items-center gap-2 text-sm text-gray-400">
        <input type="checkbox" name="save" defaultChecked className="rounded" />
        Save payment method for future use
      </label>
      <button
        type="submit"
        disabled={!stripe || loading}
        className="w-full py-2.5 px-4 bg-blue-600 hover:bg-blue-500 disabled:bg-gray-700 text-white rounded-lg font-medium transition-colors flex items-center justify-center gap-2"
      >
        {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
        {loading ? 'Processing...' : 'Pay'}
      </button>
    </form>
  );
}

// ── Main modal ───────────────────────────────────────────────────────

interface Props { open: boolean; onClose: () => void; onComplete: () => void; }

export default function StripeTopUpModal({ open, onClose, onComplete }: Props) {
  const [config, setConfig] = useState<Config | null>(null);
  const [selected, setSelected] = useState<Tier | null>(null);
  const [customTokens, setCustomTokens] = useState('');
  const [clientSecret, setClientSecret] = useState('');
  const [step, setStep] = useState<'select' | 'pay' | 'confirming' | 'done' | 'error'>('select');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  // Fetch config on mount
  useEffect(() => {
    if (!open) return;
    setStep('select'); setClientSecret(''); setSelected(null); setError('');
    fetch('/api/billing/topup-config').then(r => r.json()).then(setConfig).catch(() => {});
  }, [open]);

  const effectiveTokens = selected?.tokens || (customTokens ? parseInt(customTokens) : 0);
  const effectiveCents = selected?.price_cents || (config ? Math.round(effectiveTokens / config.token_rate * 100) : 0);
  // one purchase = one key: a double click on Continue is one Stripe charge (billing plan 2)
  const purchaseKey = usePurchaseKey(open, effectiveTokens, effectiveCents);

  // Extract PI ID from clientSecret (format: pi_xxx_secret_yyy)
  const paymentIntentId = clientSecret ? clientSecret.split('_secret_')[0] : '';

  const handleContinue = useCallback(async () => {
    if (!effectiveTokens || !effectiveCents) return;
    setLoading(true);
    try {
      const res = await fetch('/api/billing/topup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tokens: effectiveTokens, price_cents: effectiveCents, save_payment_method: true, purchase_key: purchaseKey }),
      });
      const data = await res.json();
      if (data.client_secret) {
        setClientSecret(data.client_secret);
        setStep('pay');
      } else {
        setError(data.error || data.detail || 'Failed to create payment');
        setStep('error');
      }
    } catch {
      setError('Network error');
      setStep('error');
    }
    setLoading(false);
  }, [effectiveTokens, effectiveCents, purchaseKey]);

  // After Stripe payment succeeds → confirm with our backend → credit wallet
  const handlePaymentSuccess = useCallback(async () => {
    setStep('confirming');
    try {
      const res = await fetch('/api/billing/topup-confirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ payment_intent_id: paymentIntentId }),
      });
      const data = await res.json();
      if (data.status === 'completed' || data.status === 'already_completed') {
        setStep('done');
        setTimeout(() => { onComplete(); onClose(); }, 1500);
      } else {
        // Payment went through but confirm had issue, still show done
        // (webhook will handle it eventually)
        setStep('done');
        setTimeout(() => { onComplete(); onClose(); }, 1500);
      }
    } catch {
      // Network error on confirm, payment still succeeded, show done
      setStep('done');
      setTimeout(() => { onComplete(); onClose(); }, 1500);
    }
  }, [paymentIntentId, onComplete, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60">
      <div className="bg-gray-900 border border-gray-800 rounded-xl shadow-2xl w-full max-w-md mx-4 max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-gray-800">
          <h2 className="text-lg font-semibold text-body">Top Up Tokens</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-body"><X className="w-5 h-5" /></button>
        </div>

        <div className="p-4 space-y-4">
          {step === 'select' && config && (
            <>
              {/* Tiers */}
              <div className="grid grid-cols-3 gap-2">
                {config.tiers.map(t => (
                  <button
                    key={t.tokens}
                    onClick={() => { setSelected(t); setCustomTokens(''); }}
                    className={`p-3 rounded-lg border text-center transition-colors ${
                      selected?.tokens === t.tokens
                        ? 'border-blue-500 bg-blue-500/10 text-blue-400'
                        : 'border-gray-700 hover:border-gray-600 text-gray-300'
                    }`}
                  >
                    <div className="text-lg font-bold">{(t.tokens / 1000).toFixed(0)}K</div>
                    <div className="text-xs text-gray-500">{t.label}</div>
                  </button>
                ))}
              </div>

              {/* Custom */}
              <div>
                <label className="text-sm text-gray-400">Or enter custom amount:</label>
                <div className="flex items-center gap-2 mt-1">
                  <input
 type="number"
 value={customTokens}
 onChange={e => { setCustomTokens(e.target.value); setSelected(null); }}
 placeholder="10000"
 min={config.custom_min_cents * config.token_rate / 100}
 className="field-chrome flex-1 border rounded-lg px-3 py-2 text-body"
 />
                  <span className="text-gray-500 text-sm">
                    = ${(effectiveCents / 100).toFixed(2)}
                  </span>
                </div>
              </div>

              <button
                onClick={handleContinue}
                disabled={!effectiveTokens || loading}
                className="w-full py-2.5 bg-blue-600 hover:bg-blue-500 disabled:bg-gray-700 text-white rounded-lg font-medium flex items-center justify-center gap-2"
              >
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                Continue to Payment, ${(effectiveCents / 100).toFixed(2)}
              </button>
            </>
          )}

          {step === 'pay' && clientSecret && config && (
            <Elements stripe={getStripe(config.publishable_key)} options={{ clientSecret, appearance: { theme: 'night', variables: { colorPrimary: '#3b82f6' } } }}>
              <CheckoutForm
                onSuccess={handlePaymentSuccess}
                onError={msg => { setError(msg); setStep('error'); }}
              />
            </Elements>
          )}

          {step === 'confirming' && (
            <div className="text-center py-8">
              <Loader2 className="w-12 h-12 text-blue-500 mx-auto mb-3 animate-spin" />
              <p className="text-body font-medium">Confirming payment...</p>
              <p className="text-gray-400 text-sm">Adding tokens to your wallet</p>
            </div>
          )}

          {step === 'done' && (
            <div className="text-center py-8">
              <CheckCircle className="w-12 h-12 text-green-500 mx-auto mb-3" />
              <p className="text-body font-medium">Payment successful!</p>
              <p className="text-gray-400 text-sm">{effectiveTokens.toLocaleString()} tokens added to your wallet</p>
            </div>
          )}

          {step === 'error' && (
            <div className="text-center py-8">
              <AlertCircle className="w-12 h-12 text-red-500 mx-auto mb-3" />
              <p className="text-body font-medium">Payment failed</p>
              <p className="text-gray-400 text-sm">{error}</p>
              <button onClick={() => setStep('select')} className="mt-4 text-blue-400 hover:text-blue-300 text-sm">Try again</button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
