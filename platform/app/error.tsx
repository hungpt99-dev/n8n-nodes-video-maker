"use client";

import { useEffect } from "react";
import { AlertTriangle } from "lucide-react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { getClientTranslator } from "@/lib/i18n/client";
import { DEFAULT_LOCALE, type Locale } from "@/lib/i18n/core";

/**
 * Root error boundary. It renders outside the locale context, so it reads the
 * locale from `<html lang>` (set by the root layout) instead of a cookie.
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const router = useRouter();
  const lang = typeof document === "undefined" ? DEFAULT_LOCALE : document.documentElement.lang;
  const t = getClientTranslator(lang as Locale);

  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="grid min-h-screen place-items-center bg-background px-6 text-foreground">
      <div className="max-w-md text-center">
        <AlertTriangle className="mx-auto mb-3 h-8 w-8 text-destructive" aria-hidden />
        <h1 className="text-lg font-semibold">{t("error.title")}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{t("error.description")}</p>
        <div className="mt-6 flex justify-center gap-2">
          <Button onClick={reset}>{t("error.retry")}</Button>
          <Button variant="outline" onClick={() => router.push("/projects")}>
            {t("error.backHome")}
          </Button>
        </div>
      </div>
    </div>
  );
}
