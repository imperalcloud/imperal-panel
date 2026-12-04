'use client';
import { useState } from 'react';

type Props = {
  name: string;
  placeholder?: string;
  autoComplete?: string;
  required?: boolean;
  value?: string;
  onChange?: (v: string) => void;
};

export default function PasswordInput({ name, placeholder = '••••••••', autoComplete = 'current-password', required = true, value, onChange }: Props) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input
 name={name}
 type={show ? 'text' : 'password'}
 required={required}
 autoComplete={autoComplete}
 placeholder={placeholder}
 {...(value !== undefined ? { value, onChange: (e) => onChange?.(e.target.value) } : {})}
 className="field-chrome w-full px-4 py-3 pr-11 rounded-xl border text-body focus:outline-none focus:border-blue-500 text-sm"
 />
      <button
        type="button"
        aria-label={show ? 'Hide password' : 'Show password'}
        onClick={() => setShow((s) => !s)}
        className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-300 transition-colors"
      >
        {show ? (
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"/><path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"/><path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61"/><line x1="2" x2="22" y1="2" y2="22"/></svg>
        ) : (
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>
        )}
      </button>
    </div>
  );
}
