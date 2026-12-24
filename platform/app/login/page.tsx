import { getLocale } from "@/lib/i18n/server";
import { LoginForm } from "@/components/app/login-form";

export default function LoginPage() {
  return <LoginForm locale={getLocale()} />;
}
