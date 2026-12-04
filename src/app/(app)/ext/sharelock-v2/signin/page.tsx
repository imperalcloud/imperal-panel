'use client';
import { useState, FormEvent } from 'react';
import Link from 'next/link';

/**
 * Sharelock Sign-in, second-step unlock for an already-authenticated
 * Imperal user. Verifies Sharelock credentials and writes the unlock
 * record; the Imperal session is untouched.
 */
export default function SharelockSigninPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/ext/sharelock/signin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Sign-in failed. Please try again.');
        return;
      }
      // Hard navigation: a full server round-trip so the just-written
      // unlock is read live (no stale client/router cache) and Sharelock
      // opens on the FIRST sign-in.
      window.location.assign('/ext/sharelock-v2');
    } catch {
      setError('Sign-in failed. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-[60vh] flex items-center justify-center">
      <div className="w-full max-w-sm px-4">
        <h1 className="text-2xl font-bold text-center mb-2">Sign in to Sharelock</h1>
        <p className="text-sm text-gray-500 text-center mb-6">
          Sharelock requires its own sign-in. Use your Sharelock account credentials.
        </p>
        <form onSubmit={handleSubmit} className="space-y-4">
          <input
            type="email"
            value={email}
            onChange={e => setEmail(e.target.value)}
            placeholder="Sharelock email"
            required
            autoComplete="username"
            className="w-full px-4 py-3 rounded-lg bg-gray-100 dark:bg-gray-800 text-gray-900 dark:text-gray-100 placeholder-gray-400 dark:placeholder-gray-500 border border-gray-300 dark:border-gray-700 focus:outline-none focus:border-blue-500"
          />
          <input
            type="password"
            value={password}
            onChange={e => setPassword(e.target.value)}
            placeholder="Password"
            required
            autoComplete="current-password"
            className="w-full px-4 py-3 rounded-lg bg-gray-100 dark:bg-gray-800 text-gray-900 dark:text-gray-100 placeholder-gray-400 dark:placeholder-gray-500 border border-gray-300 dark:border-gray-700 focus:outline-none focus:border-blue-500"
          />
          {error && <p className="text-sm text-red-500">{error}</p>}
          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold disabled:opacity-50"
          >
            {loading ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
        <p className="text-sm text-gray-500 text-center mt-4">
          No account?{' '}
          <Link href="/ext/sharelock-v2/register" className="text-blue-500 hover:underline">
            Register with invite code
          </Link>
        </p>
      </div>
    </div>
  );
}
