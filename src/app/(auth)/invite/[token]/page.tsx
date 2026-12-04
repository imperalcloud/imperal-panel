'use client';
import { useState, useEffect, use, FormEvent } from 'react';

export default function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const [valid, setValid] = useState<boolean | null>(null);
  const [email, setEmail] = useState('');
  const [emailHint, setEmailHint] = useState('');
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetch(`/api/invites/validate/${token}`)
      .then(r => r.json())
      .then(d => { setValid(d.valid); setEmailHint(d.email_hint || ''); });
  }, [token]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      await fetch('/api/auth/invite-accept', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ raw_token: token, email }),
      });
      setSent(true);
    } finally {
      setLoading(false);
    }
  }

  const cls = "min-h-screen flex items-center justify-center bg-app text-body";
  if (valid === null) return <div className={cls}>Loading...</div>;
  if (!valid) return <div className={cls}>Invite expired or already used.</div>;
  if (sent) return <div className={`${cls} flex-col gap-2`}><p className="text-2xl">Check your email</p><p className="text-gray-400 text-sm">Sign-in link sent to {email}</p></div>;

  return (
    <div className="min-h-screen flex items-center justify-center bg-app">
      <div className="w-full max-w-sm px-4">
        <h1 className="text-2xl font-bold text-body text-center mb-6">Accept Invitation</h1>
        <form onSubmit={handleSubmit} className="space-y-4">
          <input
 type="email"
 value={email || emailHint}
 onChange={e => setEmail(e.target.value)}
 placeholder={emailHint || 'Enter your email'}
 required
 className="field-chrome w-full px-4 py-3 rounded-lg border text-body focus:outline-none focus:border-blue-500"
 />
          <button type="submit" disabled={loading}
            className="w-full py-3 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold disabled:opacity-50">
            {loading ? 'Sending...' : 'Accept & Sign In'}
          </button>
        </form>
      </div>
    </div>
  );
}
