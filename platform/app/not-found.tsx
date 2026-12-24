import Link from "next/link";
import { FileQuestion } from "lucide-react";
import { getLocale, getTranslator } from "@/lib/i18n/server";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  const t = getTranslator(getLocale());
  return (
    <div className="grid min-h-screen place-items-center bg-background px-6 text-foreground">
      <div className="max-w-md text-center">
        <FileQuestion className="mx-auto mb-3 h-8 w-8 text-muted-foreground" aria-hidden />
        <h1 className="text-lg font-semibold">{t("notFound.title")}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{t("notFound.description")}</p>
        <Button asChild className="mt-6">
          <Link href="/projects">{t("error.backHome")}</Link>
        </Button>
      </div>
    </div>
  );
}
