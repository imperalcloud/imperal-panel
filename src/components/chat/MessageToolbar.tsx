'use client';
import { useState, useCallback } from 'react';

interface Props {
  content: string;
  visible: boolean;
}

export default function MessageToolbar({ content, visible }: Props) {
  const [copied, setCopied] = useState(false);

  const copy = useCallback(() => {
    navigator.clipboard.writeText(content).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  }, [content]);

  if (!visible) return null;

  return (
    <div
      className="absolute -top-7 right-1 z-20"
      style={{ animation: 'toolbar-fade-in 150ms ease-out' }}
    >
      <button
        onClick={copy}
        className="flex items-center gap-1 px-2 py-1 bg-gray-800 border border-gray-700 rounded-lg shadow-lg shadow-black/30 hover:bg-gray-700 transition-colors"
      >
        {copied ? (
          <>
            <svg className="w-3 h-3 text-green-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
            </svg>
            <span className="text-[10px] text-green-400">Copied</span>
          </>
        ) : (
          <>
            <svg className="w-3 h-3 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
            </svg>
            <span className="text-[10px] text-gray-400">Copy</span>
          </>
        )}
      </button>
    </div>
  );
}
