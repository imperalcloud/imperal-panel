'use client';
import { useState } from 'react';
import { useFormStatus } from 'react-dom';
import PasswordInput from './PasswordInput';

function Submit({ disabled }: { disabled: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={disabled || pending}
      className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:bg-blue-600/40 disabled:cursor-not-allowed text-white font-semibold text-sm transition-all mt-1 min-h-[48px]"
    >
      {pending ? 'Updating...' : 'Update password'}
    </button>
  );
}

export default function ResetPasswordForm({ action, token }: { action: (fd: FormData) => void | Promise<void>; token: string }) {
  const [pw, setPw] = useState('');
  const [confirm, setConfirm] = useState('');
  const mismatch = confirm.length > 0 && pw !== confirm;
  const ready = pw.length >= 8 && pw === confirm;

  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="token" value={token} />
      <div>
        <label className="block text-xs font-medium text-gray-400 mb-1.5">New password</label>
        <PasswordInput name="new_password" autoComplete="new-password" value={pw} onChange={setPw} placeholder="At least 8 characters" />
      </div>
      <div>
        <label className="block text-xs font-medium text-gray-400 mb-1.5">Confirm password</label>
        <PasswordInput name="confirm_password" autoComplete="new-password" value={confirm} onChange={setConfirm} />
      </div>
      {mismatch && <p className="text-xs text-red-400">Passwords don&apos;t match.</p>}
      <Submit disabled={!ready} />
    </form>
  );
}
