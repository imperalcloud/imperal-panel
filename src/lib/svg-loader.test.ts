import { describe, it, expect } from 'vitest';
import { sanitizeSvg } from './svg-loader';

// ICONSANITIZE (2026-07-01): the panel inlines extension icon SVGs via
// dangerouslySetInnerHTML; sanitizeSvg is the client-side defence-in-depth belt
// (DOMPurify SVG profile) on top of the gateway's write-source sanitization.
describe('sanitizeSvg (panel icon belt: DOMPurify SVG profile)', () => {
  it('keeps a clean outline icon (path + currentColor + viewBox)', () => {
    const out = sanitizeSvg('<svg viewBox="0 0 20 20" fill="none"><path d="M3 3h14" stroke="currentColor"/></svg>');
    expect(out).toContain('<path');
    expect(out).toContain('currentColor');
    expect(out.toLowerCase()).toContain('viewbox'); // DOMPurify may lowercase, content preserved
  });

  it('strips <script>', () => {
    const out = sanitizeSvg('<svg><script>alert(1)</script><path d="M1 1"/></svg>').toLowerCase();
    expect(out).not.toContain('<script');
    expect(out).not.toContain('alert(1)');
  });

  it('strips event handlers, including the slash-delimited <svg/onload=> bypass', () => {
    expect(sanitizeSvg('<svg onload="alert(1)"><path d="M1 1"/></svg>').toLowerCase()).not.toContain('onload');
    expect(sanitizeSvg('<svg/onload="alert(1)"><path d="M1 1"/></svg>').toLowerCase()).not.toContain('onload');
    expect(sanitizeSvg('<svg><rect onmouseover="alert(1)" width="9" height="9"/></svg>').toLowerCase()).not.toContain('onmouseover');
  });

  it('strips <foreignObject>/<iframe>/<style> and javascript: hrefs', () => {
    const out = sanitizeSvg('<svg><foreignObject><iframe src="javascript:alert(1)"></iframe><style>body{display:none}</style></foreignObject><path d="M1 1"/></svg>').toLowerCase();
    expect(out).not.toContain('foreignobject');
    expect(out).not.toContain('<iframe');
    expect(out).not.toContain('<style');
    expect(sanitizeSvg('<svg><a href="javascript:alert(1)"><rect width="9" height="9"/></a></svg>').toLowerCase()).not.toContain('javascript:');
  });
});
