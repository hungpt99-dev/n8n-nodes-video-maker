import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { activeLocale } from '@/lib/i18n';
import './globals.css';

export const metadata: Metadata = {
  title: 'Video Maker Admin',
  description:
    'Admin UI for creating n8n video slideshows from images + audio with the Video Maker community node.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const locale = activeLocale(headers().get('accept-language'));
  return (
    <html lang={locale}>
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">
        {children}
      </body>
    </html>
  );
}
