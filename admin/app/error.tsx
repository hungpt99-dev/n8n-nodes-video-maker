'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { getTranslator } from '@/lib/i18n';
import { Button } from '@/components/ui';

/**
 * Root error boundary. It renders outside the locale context, so it reads the
 * locale from `<html lang>` (set by the root layout) instead of a request header.
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const router = useRouter();
  const lang = typeof document === 'undefined' ? 'en' : document.documentElement.lang;
  const t = getTranslator(lang);

  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="grid min-h-screen place-items-center px-6">
      <div className="max-w-md text-center">
        <h1 className="text-lg font-semibold">{t('error.title')}</h1>
        <p className="mt-1 text-sm text-slate-600">{t('error.description')}</p>
        <div className="mt-6 flex justify-center gap-2">
          <Button onClick={reset}>{t('error.retry')}</Button>
          <Button variant="secondary" onClick={() => router.push('/')}>
            {t('error.backHome')}
          </Button>
        </div>
      </div>
    </div>
  );
}
