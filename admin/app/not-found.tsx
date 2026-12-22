import Link from 'next/link';
import { headers } from 'next/headers';
import { activeLocale, getTranslator } from '@/lib/i18n';

export default function NotFound() {
  const t = getTranslator(activeLocale(headers().get('accept-language')));
  return (
    <div className="grid min-h-screen place-items-center px-6">
      <div className="max-w-md text-center">
        <h1 className="text-lg font-semibold">{t('notFound.title')}</h1>
        <p className="mt-1 text-sm text-slate-600">{t('notFound.description')}</p>
        <Link
          href="/"
          className="mt-6 inline-block rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700"
        >
          {t('error.backHome')}
        </Link>
      </div>
    </div>
  );
}
