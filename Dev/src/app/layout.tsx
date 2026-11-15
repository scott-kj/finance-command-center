import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import { ClientProviders } from '@/components/ClientProviders';
import { THEME_BOOTSTRAP_SCRIPT } from '@/lib/theme-bootstrap';
import './globals.css';

// Self-hosted under public/fonts (Thai + Latin merged per weight). No network requests.
const prompt = localFont({
  variable: '--font-prompt',
  display: 'swap',
  src: [
    { path: '../../public/fonts/Prompt-300.woff2', weight: '300', style: 'normal' },
    { path: '../../public/fonts/Prompt-400.woff2', weight: '400', style: 'normal' },
    { path: '../../public/fonts/Prompt-500.woff2', weight: '500', style: 'normal' },
    { path: '../../public/fonts/Prompt-600.woff2', weight: '600', style: 'normal' },
    { path: '../../public/fonts/Prompt-700.woff2', weight: '700', style: 'normal' },
    { path: '../../public/fonts/Prompt-800.woff2', weight: '800', style: 'normal' },
    { path: '../../public/fonts/Prompt-900.woff2', weight: '900', style: 'normal' },
  ],
});

const jetbrainsMono = localFont({
  variable: '--font-jetbrains',
  display: 'swap',
  src: [
    { path: '../../public/fonts/JetBrainsMono-400.woff2', weight: '400', style: 'normal' },
    { path: '../../public/fonts/JetBrainsMono-500.woff2', weight: '500', style: 'normal' },
    { path: '../../public/fonts/JetBrainsMono-600.woff2', weight: '600', style: 'normal' },
    { path: '../../public/fonts/JetBrainsMono-700.woff2', weight: '700', style: 'normal' },
  ],
});

export const metadata: Metadata = {
  title: 'Finance Command Center',
  description:
    'Personal financial dashboard — net worth, real estate portfolio, cash flow, insurance, tax planning and wealth roadmap from your own reference workbook.',
};

export const viewport: Viewport = { width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${prompt.variable} ${jetbrainsMono.variable}`} data-theme="dark" suppressHydrationWarning>
      <head>
        {/* Applies the stored colour scheme before first paint (dark by default, light opt-in). */}
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOTSTRAP_SCRIPT }} />
      </head>
      <body>
        <a href="#main" className="skip-link">Skip to content</a>
        <ClientProviders>{children}</ClientProviders>
      </body>
    </html>
  );
}
