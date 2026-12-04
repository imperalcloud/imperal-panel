'use client';

import { useState } from 'react';

/**
 * The platform logo.
 *
 * The default mark ships as /imperal-logo.svg, whose paths are hardcoded
 * `fill="white"`, invisible the moment the light theme paints a near-white
 * page. An <img> is an opaque document, so no CSS on the host page can
 * recolour it.
 *
 * So the DEFAULT mark is rendered INLINE here and painted with `currentColor`:
 * it inherits the surrounding text colour and follows the theme for free
 * (near-black on day, near-white on night, agency ink after that).
 *
 * A custom agency logo is a real remote image and keeps the <img> path,
 * including the 404 fallback, which now falls back to the inline mark rather
 * than to a white-on-white file.
 */

const DEFAULT_LOGO = '/imperal-logo.svg';

export function ImperalMark({ className = 'h-7 w-7' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 1080 1080"
      className={className}
      fill="none"
      role="img"
      aria-label="Imperal"
      xmlns="http://www.w3.org/2000/svg"
    >
      <path
        d="M961.706 725.449L862.646 786.756L818.667 720.129L818.938 719.972L542.242 304.402L264.648 721.318L541.303 881.902L678.628 801.807L724.947 871.978L539.257 986.9L118.297 727.498L540.684 93.1191L961.706 725.449Z"
        fill="currentColor"
      />
      <path
        d="M581.993 285.635L709.495 477.129L737.754 519.572L693.708 545.263L565.774 619.88L541.625 633.965L517.446 619.931L389.963 545.934L345.77 520.282L374.089 477.75L502.004 285.635L541.999 225.568L581.993 285.635Z"
        fill="transparent"
        stroke="currentColor"
        strokeWidth="96.096"
      />
    </svg>
  );
}

/** Brand logo: themed inline mark by default, a real image for agencies. */
export function BrandLogo({
  src,
  alt,
  className = 'h-7 w-7',
  interactive = false,
  tone = 'default',
}: {
  src?: string;
  alt?: string;
  className?: string;
  interactive?: boolean;
  /**
   * `on-primary` paints the inline mark for a filled brand surface (the
   * launcher block in the top bar). The mark is drawn with currentColor, and
   * the colour is set HERE rather than inherited, so a parent cannot simply
   * pass a text class -- hence the explicit prop.
   */
  tone?: 'default' | 'on-primary';
}) {
  const [failed, setFailed] = useState(false);
  const spin = interactive
    ? ' transition-transform duration-700 hover:[transform:rotateY(180deg)]'
    : '';
  const ink = tone === 'on-primary' ? 'text-on-primary' : 'text-body';

  if (failed || !src || src === DEFAULT_LOGO) {
    return (
      <span
        className={`inline-flex ${ink}${spin}`}
        style={interactive ? { transformStyle: 'preserve-3d' } : undefined}
      >
        <ImperalMark className={className} />
      </span>
    );
  }

  return (
    <img
      src={src}
      alt={alt ?? 'Imperal'}
      className={`${className} object-contain${spin}`}
      style={interactive ? { transformStyle: 'preserve-3d' } : undefined}
      onError={() => setFailed(true)}
    />
  );
}
