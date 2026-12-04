'use client';
import { useEffect, useState } from 'react';

interface Props {
  src?: string | null;
  name: string;
  size: number;
  /** 'none' is for callers that clip the avatar themselves -- e.g. the Hub
   *  button's speech bubble, where a rounded image inside a shaped, clipping
   *  wrapper would round off the very corner that makes it a bubble. */
  rounded?: 'full' | 'xl' | 'none';
  border?: boolean;
  className?: string;
  alt?: string;
}

// Single authoritative source for the platform assistant (Webbee) avatar.
// The built-in default is name-INDEPENDENT: any surface that has no custom
// avatar renders the exact same Webbee image, never a first-letter monogram.
// A custom (admin-configured) avatar always wins, so the avatar stays
// replaceable; there is no hardcoded lock over a configured value.
const FALLBACK_BUILTIN = '/icons/webbee.png';

function pickFontPx(size: number): number {
  if (size <= 20) return 10;
  if (size <= 28) return 12;
  if (size <= 40) return 14;
  if (size <= 56) return 18;
  return 22;
}

export default function AssistantAvatar({
  src,
  name,
  size,
  rounded = 'full',
  border = false,
  className = '',
  alt,
}: Props) {
  // Custom avatar if present, otherwise the one built-in default.
  const requestedSrc = src && src.length > 0 ? src : FALLBACK_BUILTIN;

  // Graceful degradation: a broken custom avatar falls back to the built-in
  // default; only if the built-in itself fails to load (asset pipeline broken
  // should never happen) do we drop to an initial as the ultimate last resort.
  const [imgSrc, setImgSrc] = useState<string | null>(requestedSrc);
  useEffect(() => { setImgSrc(requestedSrc); }, [requestedSrc]);

  const radius =
    rounded === 'full' ? 'rounded-full' : rounded === 'none' ? '' : 'rounded-xl';
  const borderCls = border ? 'border border-gray-700' : '';
  const dim = { width: `${size}px`, height: `${size}px` };

  if (imgSrc) {
    return (
      <img
        src={imgSrc}
        alt={alt ?? name}
        onError={() => setImgSrc(prev => (prev && prev !== FALLBACK_BUILTIN ? FALLBACK_BUILTIN : null))}
        className={`${radius} ${borderCls} object-cover ${className}`}
        style={dim}
      />
    );
  }

  const initial = (name || 'W').trim().charAt(0).toUpperCase() || 'W';
  return (
    <div
      className={`${radius} ${borderCls} bg-gradient-to-br from-purple-600 to-blue-500 flex items-center justify-center text-body font-bold ${className}`}
      style={{ ...dim, fontSize: `${pickFontPx(size)}px` }}
      aria-label={alt ?? name}
    >
      {initial}
    </div>
  );
}
