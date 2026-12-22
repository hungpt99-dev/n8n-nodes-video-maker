import AdminApp from '@/components/AdminApp';
import { activeLocale } from '@/lib/i18n';
import { headers } from 'next/headers';

export const dynamic = 'force-dynamic';

export default function Home() {
  const locale = activeLocale(headers().get('accept-language'));
  return <AdminApp locale={locale} />;
}
