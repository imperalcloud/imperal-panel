import type { Metadata } from 'next';
import Script from 'next/script';
import { Inter } from 'next/font/google';
import { cookies } from 'next/headers';
import './globals.css';
import { ToastProvider } from '@/components/ui/Toast';
import { ThemeRoot } from '@/lib/theme/ThemeRoot';
import { ThemeProvider } from '@/lib/theme/ThemeProvider';
import type { ThemeMode } from '@/lib/theme/types';
import { getSession } from '@/lib/session';
import { resolveAgencyForRender } from '@/lib/auth/get-agency';

const inter = Inter({ subsets: ['latin'] });

export const metadata: Metadata = {
  title: 'Imperal Cloud: AI Cloud OS',
  description: 'Imperal Cloud, the world\'s first AI Cloud OS powered by ICNLI',
  icons: {
    icon: '/favicon.svg',
  },
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const cookieStore = await cookies();
  const modeCookie = cookieStore.get('imp_theme_mode')?.value;
  const initialMode: ThemeMode =
    modeCookie === 'dark' || modeCookie === 'light' ? modeCookie : 'auto';

  // Resolve the user's agency (with theme) for SSR. Failures fall through
  // to the synthetic 'default' agency so the layout always renders.
  //
  // NOTE: imp_agency_override is also honoured on unauthenticated routes
  // (/login, /enter) so visual-regression tests can verify the test-federal
  // palette without needing an active session.
  const overrideAgencyId = cookieStore.get('imp_agency_override')?.value ?? null;
  let agencyInfo: Awaited<ReturnType<typeof resolveAgencyForRender>> | null = null;
  try {
    const session = await getSession();
    const userId = session?.imperal_id || session?.user_id;
    if (userId) {
      agencyInfo = await resolveAgencyForRender(userId, overrideAgencyId);
    } else if (overrideAgencyId && process.env.IMPERAL_ALLOW_THEME_OVERRIDE === 'true') {
      // Unauthenticated page + override cookie: fetch only the theme;
      // no user-specific agency data is exposed.
      const { getAgencyTheme } = await import('@/lib/auth/get-agency');
      const overrideTheme = await getAgencyTheme(overrideAgencyId);
      if (overrideTheme) {
        agencyInfo = { agency_id: overrideAgencyId, display_name: '', domain: null, settings: null, theme: overrideTheme, _fallback: false };
      }
    }
  } catch {
    // Session resolution errors are non-fatal; ThemeRoot falls back to
    // Imperal defaults when agencyInfo is null.
  }

  const agency = agencyInfo ? { theme: agencyInfo.theme } : null;
  const analyticsSrc = process.env.NEXT_PUBLIC_ANALYTICS_SCRIPT_SRC?.trim();
  const analyticsSiteIdRaw = process.env.NEXT_PUBLIC_ANALYTICS_SITE_ID?.trim();
  const analyticsCollector =
    process.env.NEXT_PUBLIC_ANALYTICS_COLLECTOR_URL?.trim() || '/t/collect';
  const analyticsInitConfig = analyticsSiteIdRaw
    ? JSON.stringify({
        siteId: /^\d+$/.test(analyticsSiteIdRaw)
          ? Number(analyticsSiteIdRaw)
          : analyticsSiteIdRaw,
        collectorUrl: analyticsCollector,
        debug: false,
      })
    : null;

  return (
    <html
      lang="en"
      suppressHydrationWarning
      data-theme={initialMode === 'auto' ? undefined : initialMode}
    >
      <body
        suppressHydrationWarning
        className={`${inter.className} antialiased bg-surface-0 text-text`}
      >
        <ThemeRoot agency={agency}>
          <ThemeProvider initialMode={initialMode}>
            <ToastProvider>{children}</ToastProvider>
          </ThemeProvider>
        </ThemeRoot>
        {analyticsSrc ? (
          <>
            <Script src={analyticsSrc} strategy="afterInteractive" />
            {analyticsInitConfig ? (
              <Script id="panel-analytics" strategy="afterInteractive">
                {`window.whm=window.whm||function(){(window.whm.q=window.whm.q||[]).push(arguments)};whm('init',${analyticsInitConfig});`}
              </Script>
            ) : null}
          </>
        ) : null}
      </body>
    </html>
  );
}
