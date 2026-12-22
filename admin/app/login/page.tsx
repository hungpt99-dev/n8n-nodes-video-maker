import { headers } from 'next/headers';
import LoginForm from '@/components/LoginForm';
import { activeLocale } from '@/lib/i18n';

export default function LoginPage() {
  const locale = activeLocale(headers().get('accept-language'));
  return <LoginForm locale={locale} />;
}
